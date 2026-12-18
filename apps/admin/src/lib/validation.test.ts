import { describe, it, expect, vi } from "vitest";
import { adminAccountSellSchema } from "@wuliuqi/validators";
import { FormApi, FieldApi } from "@tanstack/react-form";
import { z } from "zod";
import { attributeFormSchema } from "@/features/settings/attribute-form-schema";
import { handleError } from "./api-response";
import {
  ApiError,
  mapFormError,
  moneyError,
  productErrors,
} from "./validation";

const product = {
  shopId: "",
  title: "",
  description: "",
  price: "",
  soldPrice: "",
  costPrice: "",
  email: "",
  attributes: {},
  images: [],
};
const create = { create: true, remote: true, sold: false, numericKeys: [] };
const attribute: z.input<typeof attributeFormSchema> = {
  type: "select" as const,
  label: "武器",
  attrKey: "weapon",
  enabled: "true" as const,
  unit: "",
  sortOrder: 0,
  options: [
    { label: "传说", value: "a" },
    { label: "", value: " a " },
  ],
};
describe("商品表单", () => {
  it("新建时一次显示所有缺失项，修正标题后仅消除该项", () => {
    expect(Object.keys(productErrors(product, create))).toEqual([
      "shopId",
      "title",
      "description",
      "images",
      "price",
    ]);
    expect(productErrors({ ...product, title: "账号" }, create)).toEqual({
      shopId: "请选择目标授权店铺",
      description: "商品描述至少需要 5 个字符",
      images: "请至少上传 1 张商品图片",
      price: "请输入闲鱼售价",
    });
  });
  it("仅修改本地信息时，仍校验成本和属性，跳过历史远端数据", () => {
    const options = {
      ...create,
      remote: false,
      create: false,
      numericKeys: ["count"],
    };
    expect(productErrors(product, options)).toEqual({});
    expect(
      productErrors(
        { ...product, costPrice: "-1", attributes: { count: 1.2 } },
        options,
      ),
    ).toEqual({
      costPrice: "成本价不能为负数",
      "attributes.count": "请输入非负整数",
    });
  });
  it("区分空值、零成交价和零售价", () => {
    expect(moneyError(" ", "soldPrice")).toBe("请输入实际成交价");
    expect(moneyError("0", "soldPrice")).toBeUndefined();
    expect(moneyError("0", "price")).toBeTruthy();
    expect(moneyError("1.234", "price")).toBeTruthy();
    expect(moneyError("0x10", "price")).toBeTruthy();
  });
  it("售出接口拒绝空白金额并保留主动输入的零", () => {
    for (const soldPrice of ["", "  ", null, undefined, false])
      expect(adminAccountSellSchema.safeParse({ soldPrice }).success).toBe(
        false,
      );
    for (const soldPrice of [0, "0"])
      expect(adminAccountSellSchema.parse({ soldPrice })).toEqual({
        soldPrice: 0,
      });
  });
  it("按闲鱼字节数校验标题", () => {
    expect(
      productErrors({ ...product, title: "测".repeat(31) }, create).title,
    ).toBeTruthy();
    expect(
      productErrors({ ...product, title: "测".repeat(30) }, create).title,
    ).toBeUndefined();
  });
});
describe("字段级反馈", () => {
  it("TanStack 在提交时拦截错误并在修改后重新校验", async () => {
    const onSubmit = vi.fn();
    const form = new FormApi({
      defaultValues: attribute,
      validators: { onChange: attributeFormSchema },
      onSubmit,
    });
    const dispose = form.mount();
    const label = new FieldApi({ form, name: "options[1].label" });
    const value = new FieldApi({ form, name: "options[1].value" });
    const detachLabel = label.mount(),
      detachValue = value.mount();
    await form.handleSubmit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(label.state.meta.errors[0]).toMatchObject({
      message: "请输入选项名称",
    });
    expect(value.state.meta.errors[0]).toMatchObject({
      message: "选项值不能重复",
    });
    label.handleChange("神话");
    expect(label.state.meta.isValid).toBe(true);
    expect(value.state.meta.isValid).toBe(false);
    value.handleChange("b");
    await form.handleSubmit();
    expect(onSubmit).toHaveBeenCalledOnce();
    detachLabel();
    detachValue();
    dispose();
  });
  it("选项为空时只能保存数字类型", () => {
    expect(
      attributeFormSchema.safeParse({ ...attribute, options: [] }).success,
    ).toBe(false);
    expect(
      attributeFormSchema.safeParse({ ...attribute, type: "number" }).success,
    ).toBe(true);
  });
  it("接口保留所有路径，前端精确映射到选项行", async () => {
    const result = attributeFormSchema.safeParse(attribute);
    if (result.success) throw Error("预期校验失败");
    const response = handleError(result.error, "保存失败");
    const body = await response.json();
    if (body.success) throw Error("预期错误响应");
    expect(body.error.message).toBe("请输入选项名称");
    expect(
      mapFormError(new ApiError(body.error, response.status), [
        "options[1].label",
        "options[1].value",
      ]).fields,
    ).toEqual({
      "options[1].label": "请输入选项名称",
      "options[1].value": "选项值不能重复",
    });
  });
  it("服务端的游戏属性错误能定位到动态字段", async () => {
    const error = Object.assign(new Error("武器数量必须是非负整数"), {
      status: 400,
      code: "BAD_ACCOUNT_ATTRIBUTE",
      fieldPath: ["attributes", "weapons"],
    });
    const response = handleError(error, "保存失败");
    const body = await response.json();
    if (body.success) throw Error("预期错误响应");
    expect(
      mapFormError(new ApiError(body.error, response.status), [
        "attributes.weapons",
      ]).fields,
    ).toEqual({ "attributes.weapons": error.message });
  });
  it("处理业务错误、服务端前缀及无法归属的错误", () => {
    const error = new ApiError(
      { code: "DUPLICATE_EMAIL", message: "邮箱已存在" },
      409,
    );
    expect(mapFormError(error, ["prefix", "postfix"]).fields.prefix).toBe(
      "邮箱已存在",
    );
    expect(mapFormError(error, []).message).toBe("邮箱已存在");
    const result = z
      .object({
        options: z.object({ minutes: z.number().min(1, "最小 1 分钟") }),
      })
      .safeParse({ options: { minutes: 0 } });
    if (result.success) throw Error("预期校验失败");
    expect(
      mapFormError(
        new ApiError(
          {
            code: "BAD_REQUEST",
            message: "参数错误",
            issues: result.error.issues.map((i) => ({
              message: i.message,
              path: i.path.map(String),
            })),
          },
          400,
        ),
        ["minutes"],
      ).fields.minutes,
    ).toBe("最小 1 分钟");
  });
});
