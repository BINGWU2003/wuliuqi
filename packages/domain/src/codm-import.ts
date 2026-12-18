import type {
  AccountAttributes,
  GameAttributeDefinition,
} from "@wuliuqi/types";

type Definition = Pick<
  GameAttributeDefinition,
  "label" | "attrKey" | "enabled" | "options" | "type"
>;
const aliases: Record<string, string[]> = {
  legendary_skins: ["传说皮肤", "传说"],
  mythic_skins: ["神话皮肤", "神话"],
};
function escapePattern(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function extractCodmAttributes(
  text: string,
  definitions: Definition[],
): AccountAttributes {
  const output: AccountAttributes = {};
  const normalized = text.normalize("NFKC");
  for (const field of definitions) {
    if (!field.enabled || !field.label.trim()) continue;
    if (field.type === "select") {
      const matches = field.options.filter(
        (o) => o.label.trim() && normalized.includes(o.label.normalize("NFKC")),
      );
      if (
        matches.length === 1 &&
        !normalized.includes("非" + matches[0]!.label)
      )
        output[field.attrKey] = matches[0]!.value;
      continue;
    }
    const names = [field.label, ...(aliases[field.attrKey] ?? [])]
      .map(escapePattern)
      .join("|");
    const values = new Set<number>();
    const patterns = [
      new RegExp(
        "(?<![\\d.负-])(\\d{1,8})\\s*(?:把|个|款|套)?\\s*(?:" + names + ")",
        "gu",
      ),
      new RegExp(
        "(?:" +
          names +
          ")[ \\t]*(?:数量)?[ \\t]*[:xX×=][ \\t]*(\\d{1,8})(?![\\d.元])",
        "gu",
      ),
    ];
    for (const pattern of patterns)
      for (const match of normalized.matchAll(pattern))
        values.add(Number(match[1]));
    if (values.size === 1) output[field.attrKey] = [...values][0]!;
  }
  return output;
}

export function validatedSuggestions(
  input: unknown,
  definitions: Definition[],
  text: string,
) {
  const attributes: AccountAttributes = {};
  if (!Array.isArray(input)) return attributes;
  for (const record of input) {
    if (!record || typeof record !== "object") continue;
    const { key, value, evidence } = record;
    const field = definitions.find((f) => f.enabled && f.attrKey === key);
    if (
      !field ||
      typeof evidence !== "string" ||
      !evidence.trim() ||
      evidence.length > 100 ||
      !text.includes(evidence)
    )
      continue;
    if (
      field.type === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 99999999 &&
      new RegExp("(?<![\\d.-])" + value + "(?![\\d.])").test(evidence)
    )
      attributes[field.attrKey] = value;
    if (
      field.type === "select" &&
      field.options.some((o) => o.value === value && evidence.includes(o.label))
    )
      attributes[field.attrKey] = value;
  }
  return attributes;
}
