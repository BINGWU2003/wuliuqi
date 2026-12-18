import { it, expect, vi } from "vitest";
import { createXianyuClient } from "@wuliuqi/xianyu";
import { adminAccountUpdateSchema } from "@wuliuqi/validators";
import { processPublication, publicationOptions } from "./publication";
import { getShopAccountById } from "./shop-accounts";
import { prisma } from "@wuliuqi/db";
import { reviewListing, stageListings, stagedListings } from "./xianyu";
import {
  deleteAdminAccount,
  getAdminAccountById,
  updateAdminAccountStatus,
  updateAdminAccount,
  createAdminAccount,
} from "./admin";

// Run only on a disposable, freshly migrated loopback database.
it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "审核并发、单店发布、改价、下架和删除保护",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    expect(await prisma.codmAccount.count()).toBe(0);
    const remote = {
      itemId: "100",
      productId: "200",
      updated: 11,
      shop: { id: "3", name: "s", username: "u", valid: true },
      status: 22,
      title: "CODM 15把神话，32把传说",
      description: "<img onerror=test>\ntext",
      priceCents: 1010,
      images: ["https://example.com/a.png"],
    };
    await stageListings([remote]);
    await stageListings([remote]);
    const first = await stagedListings(1);
    expect(first.count).toBe(1);
    const row = first.list[0]!;
    expect(row.state).toBe("pending");
    vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
    expect(
      adminAccountUpdateSchema.safeParse({ publishShopIds: ["1", "2"] })
        .success,
    ).toBe(false);
    await expect(stageListings([remote, remote])).rejects.toMatchObject({
      code: "MULTI_SHOP",
    });
    const sdk = createXianyuClient("test", "test", async () =>
      Response.json({
        code: 0,
        data: {
          product_id: "200",
          product_status: 22,
          stock: 1,
          title: remote.title,
          price: 1010,
          update_time: 11,
          publish_shop: [
            {
              user_name: "u",
              item_id: "100",
              title: remote.title,
              images: remote.images,
              content: remote.description,
            },
          ],
        },
      }),
    );
    await reviewListing("100", row.version, "ignore", 1, undefined, sdk);
    await stageListings([remote]);
    expect((await stagedListings(1)).count).toBe(0);
    const ignored = (await stagedListings(1, true)).list[0]!;
    await reviewListing("100", ignored.version, "restore", 1, undefined, sdk);
    const pending = (await stagedListings(1)).list[0]!;
    await reviewListing(
      "100",
      pending.version,
      "save",
      1,
      { title: "暂存" },
      sdk,
    );
    expect(await prisma.codmAccount.count()).toBe(0);
    await prisma.codmEmail.create({
      data: { prefix: "review", postfix: "@example.com", bindStatus: 2 },
    });
    const current = (await stagedListings(1)).list[0]!;
    const submit = () =>
      reviewListing(
        "100",
        current.version,
        "approve",
        1,
        {
          title: "审核修订",
          description: "测试描述文本",
          price: 88,
          images: remote.images,
          email: "review@example.com",
          status: 1,
        },
        sdk,
      );
    const results = await Promise.allSettled([submit(), submit()]);
    expect(
      results.filter((r) => r.status === "fulfilled"),
      JSON.stringify(results),
    ).toHaveLength(1);
    expect(await prisma.codmAccount.count()).toBe(1);
    expect(await prisma.xianyuPublication.findFirst()).toMatchObject({
      productId: "200",
      syncContent: true,
    });
    expect((await stagedListings(1)).count).toBe(0);
    for (const [shopId, province] of [
      ["1", 1],
      ["2", 4],
    ] as const) {
      await prisma.xianyuPublishTemplate.create({
        data: {
          shopId,
          productId: "10001",
          profile: {
            item_biz_type: 1,
            sp_biz_type: 2,
            channel_cat_id: "test",
            shops: [
              {
                authorize_id: shopId,
                province,
                city: province + 1,
                district: province + 2,
              },
            ],
          },
        },
      });
    }
    try {
      const payload = {
        serialNumber: undefined,
        xianyuUrl: undefined,
        gameKey: "codm" as const,
        title: "测试账号",
        description: "<p>测试商品描述</p>",
        images: ["https://example.com/a.png"],
        price: 100,
        costPrice: 9,
        status: 1 as const,
        attributes: {},
      };
      await prisma.codmEmail.create({
        data: { prefix: "private", postfix: "@example.com", bindStatus: 2 },
      });
      await prisma.codmEmail.create({
        data: { prefix: "local", postfix: "@example.com", bindStatus: 2 },
      });
      const local = await createAdminAccount({
        ...payload,
        email: "local@example.com",
      });
      expect(local.status).toBe(1);
      expect(
        await prisma.xianyuPublication.findUnique({
          where: { accountId: local.id },
        }),
      ).toBeNull();
      const created = await createAdminAccount({
        ...payload,
        publishShopId: "1",
        email: "private@example.com",
      });
      expect(created.status).toBe(1);
      const remoteProduct = {
        product_id: "123456",
        product_status: 21,
        title: payload.title,
        price: 10000,
        stock: 1,
        update_time: 50,
        publish_shop: [
          {
            item_id: "555",
            user_name: "user",
            title: payload.title,
            content: "测试商品描述\n",
            images: payload.images,
          },
        ],
      };
      const send = vi.fn<typeof fetch>(async (url, init) => {
        const path = new URL(url instanceof Request ? url.url : url).pathname
          .split("/")
          .at(-1);
        const ok = (data: unknown) => Response.json({ code: 0, data });
        if (path === "list")
          return ok({
            list: [
              { authorize_id: 1, user_name: "user", is_valid: true },
              { authorize_id: 2, user_name: "second", is_valid: true },
            ],
          });
        if (path === "detail") return ok(remoteProduct);
        if (path === "create")
          return ok({ product_id: "123456", product_status: 21 });
        if (path === "publish") return ok({});
        if (path === "edit") {
          remoteProduct.price = JSON.parse(
            await new Response(init?.body).text(),
          ).price;
          return ok({ product_id: "123456", product_status: 22 });
        }
        if (path === "downShelf") {
          remoteProduct.product_status = 31;
          remoteProduct.update_time++;
          return ok({});
        }
        throw Error("unexpected path");
      });
      const client = createXianyuClient("test", "test", send);
      expect(
        (await publicationOptions(undefined, client)).shops.map(
          (s) => s.selected,
        ),
      ).toEqual([false, false]);
      expect(
        (await publicationOptions(created.id, client)).shops.map(
          (s) => s.selected,
        ),
      ).toEqual([true, false]);
      expect(await processPublication(created.id, "auto", client)).toBe(
        "pending",
      );
      const read = () =>
        prisma.codmAccount.findUniqueOrThrow({ where: { id: created.id } });
      expect((await read()).status).toBe(1);
      remoteProduct.product_status = 22;
      expect(await processPublication(created.id, "check", client)).toBe(
        "confirmed",
      );
      expect((await read()).status).toBe(1);
      expect(
        send.mock.calls.some(([url]) =>
          new URL(url instanceof Request ? url.url : url).pathname.endsWith(
            "/edit",
          ),
        ),
      ).toBe(false);
      expect((await publicationOptions(created.id, client)).locked).toBe(true);
      await expect(
        updateAdminAccount(
          created.id,
          adminAccountUpdateSchema.parse({ publishShopId: "2" }),
        ),
      ).rejects.toMatchObject({ code: "FIXED_SHOPS" });
      await updateAdminAccount(
        created.id,
        adminAccountUpdateSchema.parse({ price: 123.45 }),
      );
      expect(await processPublication(created.id, "auto", client)).toBe(
        "confirmed",
      );
      expect(remoteProduct.price).toBe(12345);
      remoteProduct.update_time++;
      await updateAdminAccount(
        created.id,
        adminAccountUpdateSchema.parse({ price: 88 }),
      );
      expect(await processPublication(created.id, "auto", client)).toBe(
        "conflict",
      );
      expect(remoteProduct.price).toBe(12345);
      await updateAdminAccountStatus(created.id, 2);
      expect(await processPublication(created.id, "auto", client)).toBe(
        "confirmed",
      );
      expect(remoteProduct.product_status).toBe(31);
      await updateAdminAccount(
        created.id,
        adminAccountUpdateSchema.parse({ price: 90 }),
      );
      expect(await processPublication(created.id, "auto", client)).toBe(
        "confirmed",
      );
      expect(remoteProduct.price).toBe(9000);
      expect(remoteProduct.product_status).toBe(31);
      remoteProduct.product_status = 22;
      await updateAdminAccount(
        created.id,
        adminAccountUpdateSchema.parse({ status: 2, price: 91 }),
      );
      expect(await processPublication(created.id, "auto", client)).toBe(
        "confirmed",
      );
      expect(remoteProduct.price).toBe(9100);
      expect(remoteProduct.product_status).toBe(31);
      expect(
        send.mock.calls.filter(([url]) =>
          (url instanceof Request ? url.url : url.toString()).includes(
            "/create?",
          ),
        ),
      ).toHaveLength(1);
      expect(JSON.stringify(send.mock.calls)).not.toContain("costPrice");
      expect(JSON.stringify(send.mock.calls)).not.toContain(
        "private@example.com",
      );
      const createCall = send.mock.calls.find(([url]) =>
        (url instanceof Request ? url.url : url.toString()).includes(
          "/create?",
        ),
      );
      expect(
        JSON.parse(await new Response(createCall?.[1]?.body).text())
          .publish_shop,
      ).toHaveLength(1);
      remoteProduct.product_status = 22;
      await expect(deleteAdminAccount(local.id)).rejects.toThrow("下架");
      await updateAdminAccountStatus(local.id, 2);
      await deleteAdminAccount(local.id);
      expect(await getAdminAccountById(local.id)).toBeNull();
      expect(await getShopAccountById(local.id)).toBeNull();
      expect(
        await prisma.xianyuSyncLog.count({
          where: { direction: "out", accountId: String(created.id) },
        }),
      ).toBeGreaterThan(1);
    } finally {
      vi.unstubAllEnvs();
    }
  },
  20000,
);
