import { it, expect, vi } from "vitest";
import { createXianyuClient } from "@wuliuqi/xianyu";
import { adminAccountUpdateSchema } from "@wuliuqi/validators";
import {
  processPublication,
  publicationOptions,
  recoverPublication,
} from "./publication";
import { getShopAccountById } from "./shop-accounts";
import { prisma } from "@wuliuqi/db";
import { createStagedDraft, stageListings, stagedListings } from "./xianyu";
import {
  deleteAdminAccount,
  recycleBin,
  restoreAdminAccount,
  getAdminAccountById,
  updateAdminAccountStatus,
  updateAdminAccount,
  createAdminAccount,
} from "./admin";

// Run only on a disposable, freshly migrated loopback database.
it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "重复导入、草稿、重复链接与版本保护",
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
    await expect(createStagedDraft("100", "old")).rejects.toMatchObject({
      code: "STALE_LISTING",
    });
    const result = await createStagedDraft("100", row.version);
    expect(result.serialNumber).toBe("#CODM-1");
    await expect(createStagedDraft("100", row.version)).rejects.toMatchObject({
      code: "STALE_LISTING",
    });
    const account = await prisma.codmAccount.findUniqueOrThrow({
      where: { id: BigInt(result.accountId) },
    });
    expect(account.describe).toBe("&lt;img onerror=test&gt;<br>text");
    expect(account.status).toBe(2);
    expect(account.attributes).toMatchObject({
      mythic_skins: 15,
      legendary_skins: 32,
    });
    expect(Number(account.price)).toBe(10.1);
    await stageListings([
      { ...remote, itemId: "102", shop: { ...remote.shop, id: "4" } },
    ]);
    const second = (await stagedListings(1)).list.find(
      (entry) => entry.itemId === "102",
    )!;
    await expect(
      createStagedDraft("102", second.version),
    ).rejects.toMatchObject({
      code: "EXISTING_ACCOUNT",
    });
    expect((await stageListings([remote]))[0]?.state).toBe("draft");
    expect((await stageListings([{ ...remote, status: 31 }]))[0]?.state).toBe(
      "matched",
    );
    await expect(
      stageListings([{ ...remote, updated: 10 }]),
    ).rejects.toMatchObject({ code: "STALE_LISTING" });
    const other = { ...remote, itemId: "101", productId: "201" };
    for (const serialNumber of ["A", "B"])
      await prisma.codmAccount.create({
        data: {
          serialNumber,
          title: "test",
          xianyuUrl: "https://www.goofish.com/item?id=101",
        },
      });
    expect((await stageListings([other]))[0]).toMatchObject({
      state: "conflict",
      differences: ["重复链接"],
    });
    expect(await prisma.codmAccount.count()).toBe(3);
    vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
    vi.stubEnv(
      "XIANYU_PUBLISH_PROFILE",
      JSON.stringify({
        item_biz_type: 1,
        sp_biz_type: 2,
        channel_cat_id: "test",
        shops: [
          { authorize_id: "1", province: 1, city: 2, district: 3 },
          { authorize_id: "2", province: 4, city: 5, district: 6 },
        ],
      }),
    );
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
      const created = await createAdminAccount({
        ...payload,
        publishShopIds: ["1"],
        email: "private@example.com",
      });
      expect(created.status).toBe(2);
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
        (await publicationOptions(created.id, client)).shops.map(
          (s) => s.selected,
        ),
      ).toEqual([true, false]);
      expect(await processPublication(created.id, "auto", client)).toBe(
        "pending",
      );
      const read = () =>
        prisma.codmAccount.findUniqueOrThrow({ where: { id: created.id } });
      expect((await read()).status).toBe(2);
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
          adminAccountUpdateSchema.parse({ publishShopIds: ["2"] }),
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
      await deleteAdminAccount(created.id);
      expect(await getAdminAccountById(created.id)).toBeNull();
      expect(await getShopAccountById(created.id)).toBeNull();
      const archived = (await recycleBin(1)).list[0]!;
      expect(archived.serialNumber).toBe(created.serialNumber);
      await expect(
        restoreAdminAccount(created.id, archived.deletedAt),
      ).rejects.toMatchObject({ code: "WAIT_FOR_OFFLINE" });
      expect(await processPublication(created.id, "auto", client)).toBe(
        "confirmed",
      );
      expect(remoteProduct.product_status).toBe(31);
      expect(
        (await restoreAdminAccount(created.id, archived.deletedAt)).needsEmail,
      ).toBe(false);
      expect(await read()).toMatchObject({
        status: 2,
        email: "private@example.com",
        deletedAt: null,
      });
      await expect(
        restoreAdminAccount(created.id, archived.deletedAt),
      ).rejects.toMatchObject({ code: "STALE_ARCHIVE" });
      await deleteAdminAccount(created.id);
      await processPublication(created.id, "auto", client);
      const again = (await recycleBin(1)).list[0]!;
      const multi = await createAdminAccount({
        ...payload,
        publishShopIds: ["1", "2"],
        email: "private@example.com",
      });
      expect(
        (await restoreAdminAccount(created.id, again.deletedAt)).needsEmail,
      ).toBe(true);
      expect((await read()).email).toBeNull();
      const lost = createXianyuClient("test", "test", async (url, init) => {
        if (
          (url instanceof Request ? url.url : url.toString()).includes(
            "/create?",
          )
        ) {
          expect(
            JSON.parse(await new Response(init?.body).text()).publish_shop,
          ).toHaveLength(2);
          throw new Error("lost response");
        }
        return send(url, init);
      });
      expect(await processPublication(multi.id, "auto", lost)).toBe("unknown");
      expect(await processPublication(multi.id, "retry", lost)).toBe("unknown");
      const task = () =>
        prisma.xianyuPublication.findUniqueOrThrow({
          where: { accountId: multi.id },
        });
      const unknown = await task();
      await expect(
        recoverPublication(multi.id, unknown.version, "123456", client),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      remoteProduct.product_id = "654321";
      remoteProduct.product_status = 22;
      remoteProduct.price = 10000;
      remoteProduct.publish_shop[0]!.item_id = "777";
      remoteProduct.publish_shop.push({
        ...remoteProduct.publish_shop[0]!,
        item_id: "778",
        user_name: "second",
      });
      await recoverPublication(multi.id, unknown.version, "654321", client);
      await expect(
        processPublication(multi.id, "retry", client, unknown.version),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await processPublication(multi.id, "retry", client)).toBe(
        "confirmed",
      );
      expect(
        await prisma.xianyuProductMapping.count({
          where: { accountId: multi.id },
        }),
      ).toBe(2);
      expect(
        send.mock.calls.filter(([url]) =>
          (url instanceof Request ? url.url : url.toString()).includes(
            "/create?",
          ),
        ),
      ).toHaveLength(1);
      const running = await prisma.xianyuPublication.update({
        where: { accountId: multi.id },
        data: { state: "running" },
      });
      await expect(
        recoverPublication(multi.id, running.version, undefined, client),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      await prisma.xianyuPublication.update({
        where: { accountId: multi.id },
        data: { updatedAt: new Date(Date.now() - 180000) },
      });
      await recoverPublication(multi.id, running.version, undefined, client);
      expect((await task()).state).toBe("queued");
      const sold = await prisma.codmAccount.create({
        data: {
          title: "sold",
          serialNumber: "sold",
          status: 3,
          soldPrice: 22,
          soldAt: new Date(),
        },
      });
      await deleteAdminAccount(Number(sold.id));
      const soldRow = (await recycleBin(1)).list[0]!;
      await restoreAdminAccount(soldRow.id, soldRow.deletedAt);
      expect((await getAdminAccountById(soldRow.id))?.status).toBe(3);
    } finally {
      vi.unstubAllEnvs();
    }
  },
  20000,
);
