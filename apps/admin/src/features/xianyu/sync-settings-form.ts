import { formOptions } from "@tanstack/react-form";
import type { syncDashboard } from "@wuliuqi/domain";
import { z } from "zod";

type SyncData = Awaited<ReturnType<typeof syncDashboard>>;
type SyncOptions = SyncData["options"];

const syncSettingsSchema = z.object({
  enabled: z.boolean(),
  push: z.boolean(),
  incremental: z.boolean(),
  full: z.boolean(),
  ai: z.boolean(),
  autoShowInShop: z.boolean(),
  minutes: z
    .number({ error: "请输入增量间隔" })
    .int("增量间隔需为整数")
    .min(1, "最小 1 分钟")
    .max(1440, "最大 1440 分钟"),
  retries: z
    .number({ error: "请输入最大重试次数" })
    .int("重试次数需为整数")
    .min(0, "不能小于 0")
    .max(3, "最大 3 次"),
});

function normalize(options: SyncOptions) {
  return {
    ...options,
    autoShowInShop: options.ai && options.autoShowInShop,
  };
}

export function syncSettingsFormOptions(
  options: SyncOptions,
  save: (value: SyncOptions) => Promise<Pick<SyncData, "options">>,
) {
  return formOptions({
    defaultValues: normalize(options),
    validators: { onChange: syncSettingsSchema },
    onSubmitMeta: undefined,
    onSubmit: async ({ value, formApi }) => {
      const saved = await save(normalize(value));
      formApi.reset(normalize(saved.options));
    },
  });
}
