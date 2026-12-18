import { runSync } from "@wuliuqi/domain";
import { suggestAttributesForText } from "./xianyu-attributes";

export function runXianyuSyncWithAi(
  input: Omit<Parameters<typeof runSync>[0], "enrichNewProduct"> = {},
) {
  return runSync({
    ...input,
    enrichNewProduct: async ({ title, description }) => {
      const { merged } = await suggestAttributesForText(
        title,
        description,
        true,
      );
      return merged;
    },
  });
}
