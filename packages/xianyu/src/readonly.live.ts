import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { it } from "vitest";
import { createPayload, createXianyuClient, profileFromDetail } from "./index";

it("只读核对授权、在售商品、发布模板和增量扫描", async () => {
  const env = parseEnv(
    readFileSync(new URL("../../../apps/admin/.env", import.meta.url), "utf8"),
  );
  if (
    env.XIANYU_MOCK === "true" ||
    process.env.XIANYU_MOCK === "true" ||
    [env.DATABASE_URL, process.env.DATABASE_URL].some(
      (url) =>
        url && URL.canParse(url) && new URL(url).pathname.endsWith("_mock"),
    )
  )
    throw Error("请勿在模拟环境运行在线核验");
  const sdk = createXianyuClient(
    env.APP_KEY,
    env.APP_SECRET,
    async (url, init) => {
      const target = new URL(url instanceof Request ? url.url : url);
      if (
        target.origin !== "https://open.goofish.pro" ||
        !["user/authorize/list", "product/list", "product/detail"].some(
          (path) => target.pathname === "/api/open/" + path,
        )
      )
        throw Error("禁止调用非只读接口");
      await new Promise((resolve) => setTimeout(resolve, 150));
      return fetch(target, { ...init, redirect: "error" });
    },
  );
  const shops = await sdk.shops();
  if (!shops.some((s) => s.is_valid)) throw Error("没有有效授权");
  const page = await sdk.products(1, 100);
  const sample = page.list.find((p) => p.product_status === 22);
  if (!sample) throw Error("首页没有可核验的在售样本");
  const detail = await sdk.detail(sample.product_id);
  if (detail.update_time !== sample.update_time || detail.product_status !== 22)
    throw Error("样本已变化，请重试");
  const profile = profileFromDetail(detail, shops);
  if (!profile) throw Error("样本的店铺或类目参数无法生成发布模板");
  const first = detail.publish_shop?.[0];
  if (!first || detail.stock !== 1) throw Error("未找到单库存刊登样本");
  const payload = createPayload(
    {
      title: first.title || detail.title,
      price: detail.price / 100,
      description: first.content ?? "",
      images: first.images ?? [],
    },
    profile,
    shops,
  );
  if (
    payload.price !== detail.price ||
    payload.publish_shop[0]?.content !== first.content?.trim()
  )
    throw Error("样本售价或描述无法无损转换，请人工核对");
  const end = Math.min(detail.update_time + 60, Math.floor(Date.now() / 1000));
  const delta = await sdk.products(1, 100, [detail.update_time - 60, end]);
  if (
    !delta.list.some(
      (p) =>
        p.product_id === sample.product_id &&
        p.update_time === detail.update_time,
    )
  )
    throw Error("增量查询首页未命中样本，请检查时间窗口、分页或并发编辑");
});
