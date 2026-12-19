export const EMPTY_VALUE = "—";

export function isEmptyDisplayValue(value: unknown) {
  return (
    value == null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function formatDisplayValue(
  value: string | number | boolean | null | undefined,
  fallback = EMPTY_VALUE,
) {
  return isEmptyDisplayValue(value) ? fallback : String(value);
}

export function formatPrice(value: number | null | undefined) {
  if (value == null) return EMPTY_VALUE;
  return new Intl.NumberFormat("zh-CN", {
    currency: "CNY",
    maximumFractionDigits: 2,
    style: "currency",
  }).format(value);
}

export function formatDate(
  value?: Date | string | number | null,
  opts?: Intl.DateTimeFormatOptions,
) {
  if (value == null || value === "") {
    return EMPTY_VALUE;
  }

  try {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return EMPTY_VALUE;
    }
    return new Intl.DateTimeFormat(
      "zh-CN",
      opts ?? {
        dateStyle: "medium",
        timeStyle: "short",
      },
    ).format(date);
  } catch {
    return EMPTY_VALUE;
  }
}
