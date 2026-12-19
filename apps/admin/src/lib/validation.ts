import type { ApiIssue, ApiResponse } from "@wuliuqi/types";

export class ApiError extends Error {
  constructor(
    public readonly detail: Extract<
      ApiResponse<never>,
      { success: false }
    >["error"],
    public readonly status: number,
  ) {
    super(detail.message);
  }
}

export type FieldMessages = Record<string, string>;
const businessFields: Record<string, string> = {
  DUPLICATE_ATTRIBUTE: "attrKey",
  DUPLICATE_EMAIL_POSTFIX: "postfix",
  EMAIL_POSTFIX_DISABLED: "postfix",
  DUPLICATE_EMAIL: "prefix",
  EMAIL_BOUND: "email",
  EMAIL_NOT_FOUND: "email",
  EMAIL_BIND_STATUS_CONFLICT: "bindStatus",
  invalid_grant: "code",
  PROFILE: "shopId",
};

export function mapFormError(error: ApiError, names: string[]) {
  const { issues, code, message } = error.detail;
  const fields: FieldMessages = {};
  const general: string[] = [];
  const fallback = businessFields[code];
  const list: ApiIssue[] = issues?.length
    ? issues
    : [{ path: fallback ? [fallback] : [], message }];
  for (const issue of list) {
    let name = issue.path.reduce<string>(
      (key, p) =>
        typeof p === "number" ? key + "[" + p + "]" : key ? key + "." + p : p,
      "",
    );
    if (name.startsWith("options.") && names.includes(name.slice(8)))
      name = name.slice(8);
    if (name === "postfix" && !names.includes(name) && names.includes("email"))
      name = "email";
    if (
      name === "shopId" &&
      names.includes("productId") &&
      !names.includes("shopId")
    )
      name = "productId";
    if (name === "items" || name.startsWith("items[")) name = "items";
    if (name.startsWith("images[")) name = "images";
    if (name && names.includes(name)) fields[name] ??= issue.message;
    else general.push(issue.message);
  }
  return { fields, message: [...new Set(general)].join(" ") };
}

export function moneyError(
  raw: string,
  kind: "price" | "soldPrice" | "costPrice",
) {
  const label = {
    price: "闲鱼售价",
    soldPrice: "实际成交价",
    costPrice: "成本价",
  }[kind];
  if (!raw.trim()) return "请输入" + label;
  const n = Number(raw);
  if (!Number.isFinite(n) || !/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(raw.trim()))
    return "请输入有效的" + label;
  if (kind === "price" && n <= 0) return "闲鱼售价必须大于 0 元";
  if (n < 0) return label + "不能为负数";
  if (Number(n.toFixed(2)) !== n) return label + "最多保留两位小数";
}

export function xianyuByteLength(text: string) {
  return Array.from(text).reduce(
    (sum, ch) => sum + (ch.charCodeAt(0) > 127 ? 2 : 1),
    0,
  );
}

export function productErrors(
  form: {
    shopId: string;
    title: string;
    description: string;
    images: string[];
    price: string;
    costPrice: string;
    soldPrice: string;
    email: string;
    attributes: Record<string, unknown>;
  },
  options: {
    create: boolean;
    remote: boolean;
    sold: boolean;
    numericKeys: string[];
  },
) {
  const errors: FieldMessages = {};
  if (options.create && !form.shopId) errors.shopId = "请选择目标授权店铺";
  if (options.remote) {
    const title = form.title.trim(),
      desc = form.description.trim();
    if (!title) errors.title = "请输入商品标题";
    else if (xianyuByteLength(title) > 60)
      errors.title = "商品标题不能超过 60 字节";
    if (xianyuByteLength(desc) < 5)
      errors.description = "商品描述至少需要 5 个字符";
    else if (xianyuByteLength(desc) > 5000)
      errors.description = "商品描述不能超过 5000 字节";
    if (form.images.length > 30) errors.images = "商品图片最多 30 张";
    else if (!form.images.length) errors.images = "请至少上传 1 张商品图片";
    const price = moneyError(form.price, "price");
    if (price) errors.price = price;
  }
  for (const key of ["costPrice", "soldPrice"] as const) {
    if (!form[key].trim() || (key === "soldPrice" && !options.sold)) continue;
    const issue = moneyError(form[key], key);
    if (issue) errors[key] = issue;
  }
  if (
    !options.sold &&
    form.email.trim() &&
    !/^[^@\s]+@[^@\s]+$/.test(form.email.trim())
  )
    errors.email = "请输入有效的邮箱地址";
  if (!options.sold && form.email.trim().length > 255)
    errors.email = "邮箱不能超过 255 个字符";
  for (const key of options.numericKeys) {
    const value = form.attributes[key];
    if (
      value !== undefined &&
      value !== "" &&
      (!Number.isInteger(Number(value)) || Number(value) < 0)
    )
      errors["attributes." + key] = "请输入非负整数";
  }
  return errors;
}
