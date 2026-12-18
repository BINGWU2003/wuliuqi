import { it, expect, vi } from "vitest";
import { prisma } from "@wuliuqi/db";
import { createXianyuClient } from "@wuliuqi/xianyu";
import { adminWrite, productHistory, restoreFields } from "./history";
import { reconcile } from "./reconcile";

it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "隔离库验证拒绝多店、解绑及历史恢复",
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
      d.product_status = 22;
      await expect(reconcile(productId, sdk)).rejects.toThrow("多店");
      expect(await prisma.xianyuProductMapping.count()).toBe(0);
      rows.pop();
      await reconcile(productId, sdk);
      const link = await prisma.xianyuProductMapping.findFirstOrThrow();
      await prisma.xianyuProductMapping.update({
        where: { itemId: link.itemId },
        data: { accountId: a.id, state: "matched", snapshot: link.remote! },
      });
      const { detach } = await import("./remove");
      await expect(
        prisma.$transaction((tx) => detach(id, tx, sdk)),
      ).rejects.toThrow("下架");
      d.product_status = 31;
      await prisma.$transaction((tx) => detach(id, tx, sdk));
      expect(await prisma.xianyuProductMapping.findFirst()).toMatchObject({
        state: "ignored",
        accountId: null,
      });
      const { removeRemoteDraft } = await import("./remove");
      const { deleteAdminAccount } = await import("./admin");
      for (const target of ["11002", "11003"]) {
        const pending = await create("test" + target, 110);
        const pid = Number(pending.id);
        await prisma.xianyuPublication.create({
          data: {
            accountId: pending.id,
            productId: target,
            usernames: [rows[0]!.user_name],
            state: "failed",
            target: 2,
          },
        });
        let deletes = 0;
        const draftSdk = createXianyuClient("test", "test", async (url) => {
          const path = new URL(url instanceof Request ? url.url : url).pathname;
          if (path.endsWith("/detail"))
            return Response.json({
              code: 0,
              data: {
                ...d,
                product_id: target,
                product_status: 21,
                publish_status: 2,
              },
            });
          if (!path.endsWith("/delete")) throw Error("意外写入");
          deletes++;
          if (target === "11002" && deletes > 1) throw Error("timeout");
          return Response.json({ code: target === "11002" ? 1 : 0 });
        });
        const remove = () => removeRemoteDraft(pid, target, draftSdk);
        if (target === "11002") {
          await expect(remove()).rejects.toThrow("错误码");
          await expect(remove()).rejects.toThrow("连接失败");
          await expect(remove()).rejects.toThrow("禁止重复删除");
          expect(deletes).toBe(2);
          expect(
            await prisma.codmAccount.findUnique({ where: { id: pid } }),
          ).toMatchObject({ deletedAt: null });
        } else {
          await remove();
          await remove();
          expect(deletes).toBe(1);
          await deleteAdminAccount(pid);
          expect(
            (await prisma.codmAccount.findUniqueOrThrow({ where: { id: pid } }))
              .deletedAt,
          ).not.toBeNull();
        }
      }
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
      expect(history.events.some((e) => e.source === "admin")).toBe(true);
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
