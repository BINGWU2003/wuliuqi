import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { XIANYU_REMOTE_STATUS } from "@wuliuqi/types";
import { SaleInfo } from "@/features/accounts/components/sale-info";
import { formatPrice } from "./format";

function renderSale(item: ComponentProps<typeof SaleInfo>["item"]) {
  return renderToStaticMarkup(
    createElement(SaleInfo, { item, onComplete: () => {} }),
  );
}

const sold = {
  remoteStatus: XIANYU_REMOTE_STATUS.sold,
  saleId: "sale",
  saleSource: "xianyu",
  soldAt: "2026-12-19T08:00:00Z",
};

it("未确认成交时保留待核实和暂停销售提示", () => {
  const item = { remoteStatus: XIANYU_REMOTE_STATUS.unlisted };
  expect(renderSale(item)).toContain("未确认成交");
  expect(renderSale({ ...item, review: "down" })).toContain("下架待判断");
  expect(renderSale({ ...item, review: "stock" })).toContain("售罄待核实");
  expect(renderSale({ ...item, review: "history" })).toContain("历史待核实");
  expect(renderSale({ ...item, protection: "revoked" })).toContain("暂停销售");
});

it("显示实际成交价、渠道和毛利，零元及负毛利也能正常展示", () => {
  const html = renderSale({ ...sold, soldPrice: 0, profit: -100 });
  expect(html).toContain(formatPrice(0));
  expect(html).toContain("闲鱼成交");
  expect(html).toContain("毛利 " + formatPrice(-100));
  expect(html).not.toContain("待补");
  const wechat = renderSale({
    ...sold,
    saleSource: "wechat",
    soldPrice: 500,
    profit: 0,
  });
  expect(wechat).toContain("微信成交");
  expect(wechat).toContain("毛利 " + formatPrice(0));
});

it("根据缺失字段提供补录按钮，保留仍在售警告，不推测渠道或毛利", () => {
  const missingPrice = renderSale({
    ...sold,
    remoteStatus: XIANYU_REMOTE_STATUS.listed,
    saleSource: "unknown",
  });
  expect(missingPrice).toContain("仍在售");
  expect(missingPrice).toContain("已成交");
  expect(missingPrice).not.toContain("闲鱼成交");
  expect(missingPrice).toContain("<button");
  expect(missingPrice).toContain("待补成交价");
  const missingTime = renderSale({
    ...sold,
    soldAt: undefined,
    soldPrice: 500,
  });
  expect(missingTime).toContain(formatPrice(500));
  expect(missingTime).toContain("待补成交时间");
  expect(missingTime).not.toContain("毛利");
});
