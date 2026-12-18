import type { ApiIssue, ApiResponse } from "@wuliuqi/types";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function ok<T>(
  data: T,
  init?: ResponseInit,
): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ success: true, data }, init);
}

export function fail(
  code: string,
  message: string,
  status: number,
  issues?: ApiIssue[],
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      success: false,
      error: { code, message, issues },
    },
    { status },
  );
}

export function parseId(rawId: string): number | null {
  const id = Number(rawId);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function handleError(error: unknown, fallbackMessage: string) {
  if (error instanceof ZodError) {
    const issues = error.issues.map(({ path, message }) => ({
      path: path.map((p) => (typeof p === "number" ? p : String(p))),
      message: /[\u4e00-\u9fff]/.test(message)
        ? message
        : "请检查此项的格式或长度",
    }));
    return fail(
      "BAD_REQUEST",
      issues[0]?.message ?? "请求参数无效",
      400,
      issues,
    );
  }

  if (error instanceof Error) {
    const known = error as Error & {
      code?: string;
      status?: number;
      fieldPath?: ApiIssue["path"];
    };

    if (known.code && known.status) {
      return fail(
        known.code,
        known.message,
        known.status,
        known.fieldPath
          ? [{ path: known.fieldPath, message: known.message }]
          : undefined,
      );
    }
  }

  console.error(fallbackMessage, error);
  return fail("INTERNAL_ERROR", fallbackMessage, 500);
}
