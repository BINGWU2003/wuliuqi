import type { Permission } from "@wuliuqi/validators";
import { Checkbox } from "@/components/ui/checkbox";

const groups: [string, [Permission, string][]][] = [
  [
    "基础权限",
    [
      ["products", "查看商品列表及详情"],
      ["shops", "查看授权店铺列表"],
    ],
  ],
  [
    "操作权限",
    [
      ["edit", "创建、编辑商品"],
      ["publish", "发布、上下架商品"],
      ["upload", "上传图片"],
      ["sync", "查看和触发同步"],
    ],
  ],
  [
    "敏感权限",
    [
      ["cost", "查看成本价"],
      ["email", "查看绑定邮箱"],
      ["price", "修改商品价格"],
      ["batch", "批量操作商品"],
      ["delete", "删除商品"],
    ],
  ],
];
export function PermissionPicker({
  value,
  onChange,
  disabled,
}: {
  value: Permission[];
  onChange: (v: Permission[]) => void;
  disabled: boolean;
}) {
  return (
    <div className="divide-y rounded-xl border px-4">
      {groups.map(([title, items]) => (
        <fieldset disabled={disabled} key={title} className="py-3">
          <legend className="float-left mb-2 w-full text-xs font-medium text-muted-foreground">
            {title}
          </legend>
          <div className="clear-both grid gap-3 sm:grid-cols-2">
            {items.map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={value.includes(key)}
                  disabled={disabled}
                  onCheckedChange={(checked) =>
                    onChange(
                      checked
                        ? [...value, key]
                        : value.filter((k) => k !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
