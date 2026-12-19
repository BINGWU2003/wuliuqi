"use client";
import { Choice, Disclosure } from "./product-controls";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import areas from "china-area-data/data.json";
import { useState } from "react";
import { mirrorRequest, type Merchant } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

type Category = {
  sp_biz_type: number;
  sp_biz_name: string;
  channel_cat_id: string;
  channel_cat_name: string;
};
type Property = {
  property_id: string;
  property_name: string;
  required: number;
  items?: { value_id: string; value_name: string; sub_property_id?: string }[];
};
type Props = {
  value: Merchant;
  change: (v: Merchant) => void;
  template?: boolean;
  advanced?: boolean;
};
function Properties({
  value: v,
  change,
  path = [],
  advanced,
}: Props & { path?: string[] }) {
  const sub_property_id = path.at(-1);
  const input = {
    action: "properties",
    sp_biz_type: v.sp_biz_type,
    channel_cat_id: v.channel_cat_id,
    sub_property_id,
  };
  const query = useQuery({
    queryKey: ["xianyu", input],
    queryFn: () => mirrorRequest<Property[]>(input),
    staleTime: 300000,
  });
  if (query.isError)
    return (
      <Button type="button" onClick={() => void query.refetch()}>
        重新获取类目属性
      </Button>
    );
  return (
    <>
      {query.data?.map((p) => {
        if (advanced !== undefined && (p.required !== 1) !== advanced)
          return null;
        const current = v.channel_pv?.find(
          (a) => a.property_id === p.property_id,
        );
        const next = p.items?.find(
          (a) => a.value_id === current?.value_id,
        )?.sub_property_id;
        return (
          <div key={p.property_id}>
            <Choice
              label={p.property_name}
              required={p.required === 1}
              value={current?.value_id ?? ""}
              options={[
                { label: "请选择", value: "" },
                ...(p.items ?? []).map((i) => ({
                  value: i.value_id,
                  label: i.value_name,
                })),
              ]}
              onChange={(value) => {
                const item = p.items?.find((i) => i.value_id === value);
                const others =
                  v.channel_pv?.filter(
                    (a) =>
                      a.property_id !== p.property_id &&
                      (!next ||
                        query.data.some(
                          (field) => field.property_id === a.property_id,
                        )),
                  ) ?? [];
                change({
                  ...v,
                  channel_pv: item
                    ? [
                        ...others,
                        {
                          property_id: p.property_id,
                          property_name: p.property_name,
                          value_id: item.value_id,
                          value_name: item.value_name,
                        },
                      ]
                    : others,
                });
              }}
            />
            {next && !path.includes(next) && path.length < 10 && (
              <Properties value={v} change={change} path={[...path, next]} />
            )}
          </div>
        );
      })}
    </>
  );
}
export function MerchantFields({ value: v, change, template }: Props) {
  const [load, setLoad] = useState(false);
  const cats = useQuery({
    queryKey: ["xianyu", "categories", 2],
    queryFn: () => mirrorRequest<Category[]>({ action: "categories" }),
    enabled: load || !!template,
    staleTime: 300000,
  });
  const numeric = {
    ...(!template
      ? { stock: "库存", province: "省 ID", city: "市 ID", district: "区 ID" }
      : {}),
    express_fee: "运费（分）",

    ...(!template ? { original_price: "原价（分）" } : {}),
  };
  const extra = (
    <>
      <Choice
        label="物流方式"
        value={String(v.express_way ?? "")}
        options={[
          { value: "", label: "沿用原配置" },
          { value: "1", label: "包邮" },
          { value: "2", label: "按距离" },
          { value: "3", label: "统一运费" },
          { value: "5", label: "无需邮寄" },
        ]}
        onChange={(value) =>
          change({ ...v, express_way: value ? Number(value) : undefined })
        }
      />
      <Choice
        label="成色"
        value={String(v.stuff_status ?? "")}
        options={[
          { value: "", label: "沿用原配置" },
          ...[100, 99, 95, 90, 80, 70, 60, 50, 0, -1].map((code) => ({
            value: String(code),
            label: "成色码 " + code,
          })),
        ]}
        onChange={(value) =>
          change({ ...v, stuff_status: value ? Number(value) : undefined })
        }
      />
      {Object.entries(numeric).map(([key, label]) => (
        <Field className="gap-1.5" key={key}>
          <FieldLabel>{label}</FieldLabel>
          <Input
            aria-label={label}
            type="number"
            value={v[key as "stock"] ?? ""}
            onChange={(e) =>
              change({
                ...v,
                [key]:
                  e.target.value === "" ? undefined : Number(e.target.value),
              })
            }
          />
        </Field>
      ))}
      {(
        [
          "service_support",
          ...(!template ? ["outer_id", "white_images"] : []),
        ] as const
      ).map((k) => (
        <Field className="gap-1.5" key={k}>
          <FieldLabel>
            {k === "outer_id"
              ? "商家编码"
              : k === "white_images"
                ? "白底图网址（设置后不可删除）"
                : "服务码（逗号分隔）"}
          </FieldLabel>
          <Input
            aria-label={k}
            value={v[k as "outer_id"] ?? ""}
            onChange={(e) => change({ ...v, [k]: e.target.value || undefined })}
          />
        </Field>
      ))}
      <Choice
        label="自提"
        value={String(v.is_self_pickup ?? "")}
        options={[
          { value: "", label: "沿用原配置" },
          { value: "true", label: "允许" },
          { value: "false", label: "关闭" },
        ]}
        onChange={(value) =>
          change({
            ...v,
            is_self_pickup: value === "" ? undefined : value === "true",
          })
        }
      />
    </>
  );
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Choice
          label="行业与类目"
          required
          onOpen={() => setLoad(true)}
          value={v.channel_cat_id ? v.sp_biz_type + "/" + v.channel_cat_id : ""}
          options={[
            {
              value: "",
              label: cats.isFetching ? "正在读取类目…" : "选择行业与类目",
            },
            ...(!cats.data && v.channel_cat_id
              ? [
                  {
                    value: v.sp_biz_type + "/" + v.channel_cat_id,
                    label: v.sp_biz_type + " / " + v.channel_cat_id,
                  },
                ]
              : []),
            ...(cats.data ?? []).map((i) => ({
              value: i.sp_biz_type + "/" + i.channel_cat_id,
              label: i.sp_biz_name + " · " + i.channel_cat_name,
            })),
          ]}
          onChange={(value) => {
            const category = cats.data?.find(
              (i) => i.sp_biz_type + "/" + i.channel_cat_id === value,
            );
            change({
              ...v,
              channel_cat_id: category?.channel_cat_id,
              sp_biz_type: category?.sp_biz_type,
              channel_pv: [],
            });
          }}
        />
        {cats.isError && (
          <Button type="button" onClick={() => void cats.refetch()}>
            重新读取类目
          </Button>
        )}
      </div>
      {v.channel_cat_id && (
        <Properties
          advanced={template ? false : undefined}
          value={v}
          change={change}
        />
      )}
      {template ? (
        <>
          <Regions value={v} change={change} />
          <div className="sm:col-span-2">
            <Disclosure title="高级配置">
              <div className="grid gap-3 sm:grid-cols-2">
                {v.channel_cat_id && (
                  <Properties advanced value={v} change={change} />
                )}
                {extra}
              </div>
            </Disclosure>
          </div>
        </>
      ) : (
        extra
      )}
      {!template && (
        <div className="sm:col-span-2">
          {v.detail_images?.map((image, index) => (
            <div className="flex gap-1" key={index}>
              {(["src", "width", "height"] as const).map((key) => (
                <Input
                  key={key}
                  aria-label={key}
                  placeholder={key}
                  value={image[key]}
                  onChange={(e) =>
                    change({
                      ...v,
                      detail_images: v.detail_images?.map((r, i) =>
                        i === index
                          ? {
                              ...r,
                              [key]:
                                key === "src"
                                  ? e.target.value
                                  : Number(e.target.value),
                            }
                          : r,
                      ),
                    })
                  }
                />
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  change({
                    ...v,
                    detail_images: v.detail_images?.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                移除
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              change({
                ...v,
                detail_images: [
                  ...(v.detail_images ?? []),
                  { src: "", width: 0, height: 0 },
                ],
              })
            }
          >
            添加详情图（地址、宽、高）
          </Button>
        </div>
      )}
    </div>
  );
}
export function fromProfile(p: Record<string, unknown>): Merchant {
  const { shops, item_biz_type: _, ...rest } = p;
  const { authorize_id: _id, ...area } =
    (shops as Record<string, unknown>[] | undefined)?.[0] ?? {};
  return { ...rest, ...area } as Merchant;
}

function Regions({ value, change }: Props) {
  const data: Record<string, Record<string, string>> = areas;
  return (
    <>
      {(["province", "city", "district"] as const).map((key, i) => {
        const parent = [86, value.province, value.city][i];
        const list = parent ? (data[String(parent)] ?? {}) : {};
        const options = Object.entries(list).map(([value, label]) => ({
          value,
          label,
        }));
        if (value[key] && !list[String(value[key])])
          options.unshift({
            label: "原地区 " + value[key],
            value: String(value[key]),
          });
        return (
          <Choice
            key={key}
            required
            disabled={!parent}
            label={["发货省份", "城市", "区县"][i]!}
            value={String(value[key] ?? "")}
            options={[{ label: "请选择", value: "" }, ...options]}
            onChange={(v) =>
              change({
                ...value,
                ...(i === 0 ? { city: undefined } : {}),
                district: undefined,
                [key]: v ? Number(v) : undefined,
              })
            }
          />
        );
      })}
    </>
  );
}
