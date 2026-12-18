"use client";
import { z } from "zod";
import { useAppForm } from "@/lib/form";
import { moneyError } from "@/lib/validation";
import { ValidatedForm } from "./validation";

export function SingleFieldForm({
  id,
  name,
  initialValue,
  label,
  onSave,
}: {
  id: string;
  name: "price" | "soldPrice" | "productId";
  initialValue: string;
  label: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const productId = name === "productId";
  const form = useAppForm({
    defaultValues: { [name]: initialValue },
    validators: {
      onChange: z.object({
        [name]: z
          .string()
          .trim()
          .superRefine((value, ctx) => {
            const error = productId
              ? /^[1-9]\d{0,18}$/.test(value)
                ? undefined
                : "请输入 1 至 19 位数字的商品编号，首位不能为 0"
              : moneyError(value, name);
            if (error) ctx.addIssue({ code: "custom", message: error });
          }),
      }),
    },
    onSubmit: async ({ value }) => {
      await onSave(value[name]!.trim());
    },
  });
  return (
    <ValidatedForm id={id} form={form} className="space-y-2 py-2">
      <form.AppField name={name}>
        {(field) => (
          <field.TextField
            required
            label={label}
            inputMode={productId ? "numeric" : "decimal"}
            placeholder={productId ? "例如：1234567890" : "请输入金额（元）"}
          />
        )}
      </form.AppField>
    </ValidatedForm>
  );
}
