import { it, expect, vi } from "vitest";
import { prisma } from "@wuliuqi/db";
import { createXianyuClient } from "@wuliuqi/xianyu";
import {
  runSync,
  enqueueNotification,
  syncDashboard,
  saveSyncOptions,
  retrySync,
} from "./sync";
import { reconcile } from "./reconcile";
import { configuredXianyuClient } from "./gateway";

it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "隔离数据库验证推送、补偿、合并、裁决、售出和重试",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    expect(await prisma.codmAccount.count()).toBe(0);
    vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
    try {
      const productId = "10001",
        shop = { authorize_id: "8001", user_name: "mock_A", is_valid: true };
      const row = {
        user_name: shop.user_name,
        item_id: "90001",
        title: "CODM",
        content: "模拟商品描述",
        images: ["https://example.invalid/a.jpg"],
      };
      const d = {
        product_id: productId,
        product_status: 22,
        price: 10000,
        title: row.title,
        stock: 1,
        update_time: 100,
        publish_shop: [row],
        source: 12,
      };
      let writes = 0,
        missing = false;
      const sdk = createXianyuClient("test", "test", async (url, init) => {
        const path = new URL(url instanceof Request ? url.url : url).pathname;
        const ok = (data: unknown) => Response.json({ code: 0, data });
        if (path.endsWith("/authorize/list")) return ok({ list: [shop] });
        if (path.endsWith("/product/list"))
          return ok({ list: missing ? [] : [d], count: missing ? 0 : 1 });
        if (path.endsWith("/detail")) return ok(d);
        writes++;
        if (path.endsWith("/edit")) {
          const body = JSON.parse(await new Response(init?.body).text());
          if (body.publish_shop) Object.assign(row, body.publish_shop[0]);
          d.price = body.price;
        } else if (path.endsWith("/downShelf")) d.product_status = 31;
        else throw Error("不应调用此接口");
        d.update_time++;
        return ok(d);
      });
      const push = { source: "push", productId, id: "event" };
      expect(await enqueueNotification(push)).toBe(true);
      expect(await enqueueNotification(push)).toBe(false);
      expect(await runSync({}, sdk)).toBe(0);
      const options = {
        enabled: true,
        push: true,
        incremental: false,
        full: false,
        ai: false,
        minutes: 5,
        retries: 0,
      };
      await saveSyncOptions({ ...options, push: false });
      expect(await runSync({}, sdk)).toBe(0);
      await saveSyncOptions(options);
      await prisma.xianyuSync.update({
        where: { id: 1 },
        data: { lease: "other", until: new Date(Date.now() + 60000) },
      });
      expect(await runSync({ pushOnly: true }, sdk)).toBe(0);
      await prisma.xianyuSync.update({
        where: { id: 1 },
        data: { until: new Date(0) },
      });
      expect(await runSync({ pushOnly: true }, sdk)).toBe(1);
      const link = await prisma.xianyuProductMapping.findFirstOrThrow();
      expect(link.state).toBe("pending");
      const { id } = await prisma.codmAccount.create({
        data: {
          serialNumber: "test",
          title: row.title,
          describe: row.content,
          images: row.images,
          price: 100,
          email: "test@example.com",
          xianyuUrl: "https://www.goofish.com/item?id=90001",
        },
      });
      await prisma.codmEmail.create({
        data: { prefix: "test", postfix: "@example.com", bindStatus: 1 },
      });
      const account = () =>
        prisma.codmAccount.findUniqueOrThrow({ where: { id } });
      await prisma.xianyuProductMapping.update({
        where: { itemId: link.itemId },
        data: { accountId: id, state: "matched", snapshot: link.remote! },
      });
      await reconcile(productId, sdk);
      row.content = "<b>测试</b>";
      d.update_time++;
      await runSync({ manual: "incremental" }, sdk);
      expect((await account()).describe).toBe("&lt;b&gt;测试&lt;/b&gt;");
      expect((await syncDashboard()).cursor).toBeGreaterThan(0);
      row.content = "模拟商品描述";
      d.price = 20000;
      d.update_time++;
      await prisma.codmAccount.update({
        where: { id },
        data: { title: "本地改标题" },
      });
      await reconcile(productId, sdk);
      expect(row.title).toBe("本地改标题");
      expect(Number((await account()).price)).toBe(200);
      await reconcile(productId, sdk);
      expect(writes).toBe(1);
      await prisma.codmAccount.update({ where: { id }, data: { price: 230 } });
      d.price = 22000;
      d.update_time++;
      await reconcile(productId, sdk);
      const c = (await syncDashboard()).conflicts[0]!;
      expect(c.fields).toEqual(["priceCents"]);
      const resolution = {
        version: c.version,
        productId,
        choices: { priceCents: "remote" as const },
      };
      d.update_time++;
      await expect(runSync({ resolution }, sdk)).rejects.toThrow("商品已变化");
      await reconcile(productId, sdk);
      resolution.version = (await syncDashboard()).conflicts[0]!.version;
      await runSync({ resolution }, sdk);
      expect(Number((await account()).price)).toBe(220);
      expect((await syncDashboard()).conflicts).toHaveLength(0);
      missing = true;
      d.product_status = 31;
      await runSync({ manual: "full" }, sdk);
      expect((await account()).status).toBe(2);
      d.product_status = 22;
      await reconcile(productId, sdk);
      expect((await account()).status).toBe(1);
      d.product_status = 23;
      await reconcile(productId, sdk);
      expect(await account()).toMatchObject({
        status: 2,
        email: "test@example.com",
        soldPrice: null,
      });
      d.product_status = 33;
      await reconcile(productId, sdk);
      expect(await account()).toMatchObject({
        status: 3,
        email: null,
        soldAt: expect.any(Date),
        soldPrice: null,
      });
      d.product_status = 22;
      await reconcile(productId, sdk);
      expect(d.product_status).toBe(31);
      expect((await account()).status).toBe(3);
      const { sellAdminAccount } = await import("./admin");
      await sellAdminAccount(Number(id), { soldPrice: 88 });
      expect(Number((await account()).soldPrice)).toBe(88);
      await expect(
        sellAdminAccount(Number(id), { soldPrice: 99 }),
      ).rejects.toThrow("不能重复出售");
      await enqueueNotification({ ...push, id: "bad" });
      await runSync(
        { pushOnly: true },
        {
          ...sdk,
          detail: async () => {
            throw Error("private");
          },
        },
      );
      expect((await syncDashboard()).errors[0]?.message).not.toContain(
        "private",
      );
      await retrySync("bad");
      await runSync({ pushOnly: true }, sdk);
      expect((await syncDashboard()).errors).toHaveLength(0);
      await saveSyncOptions({ ...options, retries: 1 });
      await enqueueNotification({ ...push, id: "retry-limit" });
      const failing = {
        ...sdk,
        detail: async () => {
          throw Error("do not log");
        },
      };
      await runSync({ pushOnly: true }, failing);
      const task = () =>
        prisma.xianyuTask.findUniqueOrThrow({ where: { id: "retry-limit" } });
      expect(await task()).toMatchObject({ state: "queued", attempts: 1 });
      expect(await runSync({ pushOnly: true }, failing)).toBe(0);
      await prisma.xianyuTask.update({
        where: { id: "retry-limit" },
        data: { due: new Date(0) },
      });
      await runSync({ pushOnly: true }, failing);
      expect(await task()).toMatchObject({ state: "failed", attempts: 2 });
      vi.stubEnv("APP_KEY", "test");
      vi.stubEnv("APP_SECRET", "test");
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ code: 0, data: d })),
      );
      const limited = configuredXianyuClient();
      await limited.detail(productId);
      await prisma.xianyuQuota.updateMany({
        where: { key: { endsWith: "/product/detail" } },
        data: { count: 100000 },
      });
      await expect(limited.detail(productId)).rejects.toMatchObject({
        status: 429,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  },
  30000,
);
