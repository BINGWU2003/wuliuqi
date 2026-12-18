export function formatPrice(value: number) {
  return new Intl.NumberFormat("zh-CN", {
    currency: "CNY",
    maximumFractionDigits: 2,
    style: "currency",
  }).format(value);
}

export function formatDate(
  value?: Date | string | number,
  opts?: Intl.DateTimeFormatOptions,
) {
  if (value === undefined || value === null || value === "") {
    return "-";
  }

  try {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "-";
    }
    return new Intl.DateTimeFormat(
      "zh-CN",
      opts ?? {
        dateStyle: "medium",
        timeStyle: "short",
      },
    ).format(date);
  } catch {
    return "-";
  }
}
