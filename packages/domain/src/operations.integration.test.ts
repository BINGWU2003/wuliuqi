import { it, expect, vi } from "vitest";
import { prisma } from "@wuliuqi/db";
import { createXianyuClient } from "@wuliuqi/xianyu";
import { mappingReview, changeMapping } from "./mapping";
import {
  adminWrite,
  productHistory,
  restoreFields,
  alertInbox,
  acknowledge,
} from "./history";
import { reconcile } from "./reconcile";
import { processPublication } from "./publication";

it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "隔离库验证多店铺关联、并发、告警和历史恢复",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    expect(await prisma.codmAccount.count()).toBe(0);
    vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
    try {
      const productId = "11001";
      const shops = ["8001", "8002"].map((authorize_id) => ({
        authorize_id,
        user_name: "mock_" + authorize_id,
        is_valid: true,
      }));
      const rows = shops.map((s, i) => ({
        user_name: s.user_name,
        item_id: String(91001 + i),
        title: "CODM传奇" + i,
        content: "模拟商品描述" + i,
        images: ["https://example.invalid/a.jpg"],
      }));
      const d = {
        product_id: productId,
        product_status: 31,
        price: 10000,
        title: rows[0]!.title,
        stock: 1,
        update_time: 100,
        publish_shop: rows,
        source: 12,
      };
      let writes = 0;
      const sdk = createXianyuClient("test", "test", async (url, init) => {
        const path = new URL(url instanceof Request ? url.url : url).pathname;
        const ok = (data: unknown) => Response.json({ code: 0, data });
        if (path.endsWith("/authorize/list")) return ok({ list: shops });
        if (path.endsWith("/detail")) return ok(d);
        if (path.endsWith("/edit")) {
          const body = JSON.parse(await new Response(init?.body).text());
          for (const r of rows)
            Object.assign(
              r,
              body.publish_shop.find(
                (x: { user_name: string }) => x.user_name === r.user_name,
              ),
            );
          d.price = body.price;
          d.update_time++;
          writes++;
          return ok(d);
        }
        throw Error("意外请求");
      });
      const create = async (serialNumber: string, price: number) => {
        await prisma.codmEmail.create({
          data: {
            prefix: serialNumber,
            postfix: "@example.com",
            bindStatus: 1,
          },
        });
        return prisma.codmAccount.create({
          data: {
            serialNumber,
            email: serialNumber + "@example.com",
            title: d.title,
            price,
            images: rows[0]!.images,
            describe: "旧描述",
            status: 2,
          },
        });
      };
      const a = await create("first", 100),
        b = await create("second", 200);
      const id = Number(a.id);
      await reconcile(productId, sdk);
      const review = (query = "") => mappingReview(productId, query, sdk);
      const start = await review();
      expect(start.owners).toHaveLength(0);
      expect(start.candidates[0]?.id).toBe(id);
      expect((await review("second")).candidates[0]?.id).toBe(Number(b.id));
      const bind = {
        action: "bind" as const,
        productId,
        accountId: id,
        version: start.version,
        accountVersion: a.updatedAt.toISOString(),
      };
      rows[1]!.content += "!";
      await expect(changeMapping(1, bind, sdk)).rejects.toThrow("变化");
      bind.version = (await review()).version;
      const results = await Promise.allSettled([
        changeMapping(1, bind, sdk),
        changeMapping(2, bind, sdk),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        await prisma.xianyuProductMapping.count({ where: { accountId: a.id } }),
      ).toBe(2);
      expect((await productHistory(id)).current.description).toBe("旧描述");
      const inbox = await alertInbox();
      expect(inbox.count).toBe(2);
      const alert = inbox.list[0]!;
      await acknowledge(1, alert.key, alert.updatedAt.toISOString());
      await expect(
        acknowledge(2, alert.key, alert.updatedAt.toISOString()),
      ).rejects.toThrow("变化");
      expect((await alertInbox()).count).toBe(1);
      await prisma.xianyuTask.updateMany({
        where: { source: "mapping" },
        data: { state: "failed" },
      });
      expect((await alertInbox()).count).toBe(2);
      const aligned = await changeMapping(
        1,
        {
          action: "align",
          productId,
          version: (await review()).version,
          source: "8002",
        },
        sdk,
      );
      expect(aligned.publish).toBe(id);
      await processPublication(id, "auto", sdk);
      expect(await prisma.xianyuPublication.findFirst()).toMatchObject({
        state: "confirmed",
      });
      expect(writes).toBe(1);
      expect(rows[0]!.content).toBe(rows[1]!.content);
      expect((await productHistory(id)).current.description).toBe(
        rows[1]!.content,
      );
      expect((await alertInbox()).list).toEqual([]);
      await prisma.xianyuPublication.updateMany({ data: { state: "unknown" } });
      expect((await alertInbox()).count).toBe(1);
      await prisma.xianyuPublication.updateMany({
        data: { state: "confirmed" },
      });
      expect((await alertInbox()).count).toBe(0);
      const unbind = async () =>
        changeMapping(
          1,
          { action: "unbind", productId, version: (await review()).version },
          sdk,
        );
      d.product_status = 22;
      await expect(unbind()).rejects.toThrow("下架");
      d.product_status = 31;
      await changeMapping(
        1,
        {
          ...bind,
          accountId: Number(b.id),
          accountVersion: b.updatedAt.toISOString(),
          version: (await review()).version,
        },
        sdk,
      );
      expect(
        (await prisma.codmAccount.findUniqueOrThrow({ where: { id } }))
          .xianyuUrl,
      ).toBeNull();
      await unbind();
      expect((await review()).owners).toHaveLength(0);
      expect((await alertInbox()).count).toBe(0);
      const old = (await productHistory(id)).current;
      await adminWrite(1, "编辑", id, (tx) =>
        tx.codmAccount.update({
          where: { id },
          data: {
            title: "新标题",
            price: 120,
            costPrice: 77,
            describe: "新描述",
            images: ["https://example.invalid/new.jpg"],
          },
        }),
      );
      const history = await productHistory(id);
      expect(history.events.some((e) => e.source === "sync")).toBe(true);
      expect(JSON.stringify(history)).not.toMatch(/costPrice|@example.com/);
      const event = history.events.find((e) => e.action === "编辑")!;
      await expect(
        restoreFields(
          1,
          Number(b.id),
          event.id,
          (await productHistory(Number(b.id))).current.version,
        ),
      ).rejects.toThrow("没有可恢复");
      await restoreFields(1, id, event.id, history.current.version);
      expect((await productHistory(id)).current).toEqual({
        ...old,
        version: expect.any(String),
      });
      const saved = await prisma.codmAccount.findUniqueOrThrow({
        where: { id },
      });
      expect(Number(saved.costPrice)).toBe(77);
      expect(saved.email).toBe(a.email);
      await expect(
        restoreFields(1, id, event.id, history.current.version),
      ).rejects.toThrow("变化");
      for (const data of [
        { status: 3 },
        { status: 2, deletedAt: new Date() },
      ]) {
        const r = await prisma.codmAccount.update({ where: { id }, data });
        await expect(
          restoreFields(1, id, event.id, r.updatedAt.toISOString()),
        ).rejects.toThrow("已售");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  },
  60000,
);
