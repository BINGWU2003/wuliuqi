export type ApiIssue = { path: (string | number)[]; message: string };
export type ApiResponse<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: { code: string; message: string; issues?: ApiIssue[] };
    };

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
