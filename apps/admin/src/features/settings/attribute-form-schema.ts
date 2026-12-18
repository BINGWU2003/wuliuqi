import { z } from "zod";
export const attributeFormSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, "请输入属性名称")
      .max(80, "属性名称不能超过 80 个字符"),
    attrKey: z
      .string()
      .trim()
      .min(1, "请输入属性键名")
      .max(80, "键名不能超过 80 个字符")
      .regex(
        /^[a-z][a-z0-9_]*$/,
        "请以小写字母开头，仅使用小写字母、数字和下划线",
      ),
    type: z.enum(["number", "select"]),
    unit: z.string(),
    enabled: z.enum(["true", "false"]),
    sortOrder: z
      .number({ error: "请输入排序值" })
      .int("排序值必须为整数")
      .min(0, "排序值不能小于 0")
      .optional()
      .refine((v) => v !== undefined, "请输入排序值"),
    options: z.array(z.object({ label: z.string(), value: z.string() })),
  })
  .superRefine((data, ctx) => {
    if (data.type === "number") {
      if (data.unit.trim().length > 20)
        ctx.addIssue({
          code: "custom",
          path: ["unit"],
          message: "单位不能超过 20 个字符",
        });
      return;
    }
    if (!data.options.length)
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "请至少添加一个选项",
      });
    const seen = new Set<string>();
    data.options.forEach((option, i) => {
      for (const key of ["label", "value"] as const) {
        const value = option[key].trim();
        const label = key === "label" ? "选项名称" : "存储值";
        const message = !value
          ? "请输入" + label
          : value.length > 80
            ? label + "不能超过 80 个字符"
            : key === "value" && seen.has(value)
              ? "选项值不能重复"
              : undefined;
        if (message)
          ctx.addIssue({ code: "custom", path: ["options", i, key], message });
      }
      seen.add(option.value.trim());
    });
  });
