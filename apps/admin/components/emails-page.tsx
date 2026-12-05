"use client";

import {
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  EMAIL_BIND_STATUS_LABELS,
  GAME_KEY,
} from "@wuliuqi/types";
import type { AdminEmail, EmailBindStatus, GameKey } from "@wuliuqi/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@wuliuqi/ui/components/alert-dialog";
import { Button } from "@wuliuqi/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@wuliuqi/ui/components/dropdown-menu";
import { Input } from "@wuliuqi/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  AlertTriangle,
  AtSign,
  ChevronLeft,
  ChevronRight,
  Edit,
  Gamepad2,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Swords,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CellTooltip } from "@/components/cell-tooltip";
import { EmailBindStatusBadge } from "@/components/status-badge";
import {
  StudioDataTable,
  type StudioColumn,
} from "@/components/studio-data-table";
import {
  CopyableText,
  StudioEmptyState,
  StudioPageHeader,
  StudioSegmentedControl,
  TableDensityToggle,
  useTableDensity,
} from "@/components/studio-primitives";
import { deleteEmail, fetchEmails } from "@/lib/client-api";
import { ADMIN_EMAILS_CHANGED_EVENT } from "@/lib/events";
import { errorMessage } from "@/lib/feedback";
import { formatDate } from "@/lib/format";

const EMAIL_PAGE_SIZE_OPTIONS = [20, 30, 40] as const;
const DEFAULT_EMAIL_PAGE_SIZE = EMAIL_PAGE_SIZE_OPTIONS[0];
const MOBILE_VIEWPORT_QUERY = "(max-width: 639px)";
const EMAIL_TABLE_MIN_WIDTH = 860;
const EMAILS_DENSITY_STORAGE_KEY = "wuliuqi-admin-emails-density";

const gameOptions: Array<{
  label: string;
  value: GameKey;
  icon: typeof Gamepad2;
}> = [
  { label: "CODM", value: GAME_KEY.codm, icon: Gamepad2 },
  { label: "三国杀", value: GAME_KEY.sanguosha, icon: Swords },
];

type LoadMode = "append" | "replace";
type EmailPendingAction = { emailId: number; name: "delete" } | null;

function isMobileViewport() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
  );
}

export function EmailsPage() {
  const [emails, setEmails] = useState<AdminEmail[]>([]);
  const [gameKeyValue, setGameKeyValue] = useState<GameKey>(DEFAULT_GAME_KEY);
  const [gameKey, setGameKey] = useState<GameKey>(DEFAULT_GAME_KEY);
  const [searchValue, setSearchValue] = useState("");
  const [keyword, setKeyword] = useState("");
  const [bindStatusValue, setBindStatusValue] = useState("all");
  const [bindStatus, setBindStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_EMAIL_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<AdminEmail | null>(null);
  const [pendingAction, setPendingAction] = useState<EmailPendingAction>(null);
  const { density, setDensity } = useTableDensity(EMAILS_DENSITY_STORAGE_KEY);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const pageRef = useRef(1);
  const requestIdRef = useRef(0);
  const totalPagesRef = useRef(0);
  const errorRef = useRef("");

  const fetchEmailPage = useCallback(
    (nextPage: number) =>
      fetchEmails({
        game_key: gameKey,
        bind_status:
          bindStatus === "all"
            ? undefined
            : (Number(bindStatus) as EmailBindStatus),
        keyword: keyword || undefined,
        limit: pageSize,
        page: nextPage,
      }),
    [bindStatus, gameKey, keyword, pageSize],
  );

  const applyPagination = useCallback(
    (pagination: { page: number; total: number; totalPages: number }) => {
      setPage(pagination.page);
      pageRef.current = pagination.page;
      setTotal(pagination.total);
      setTotalPages(pagination.totalPages);
      totalPagesRef.current = pagination.totalPages;
    },
    [],
  );

  const loadPage = useCallback(
    async (nextPage: number, mode: LoadMode = "replace") => {
      const requestId = ++requestIdRef.current;

      loadingRef.current = true;
      errorRef.current = "";
      setLoading(true);
      setError("");

      try {
        const result = await fetchEmailPage(nextPage);

        if (requestId !== requestIdRef.current) {
          return;
        }

        setEmails((current) =>
          mode === "append" ? [...current, ...result.list] : result.list,
        );
        applyPagination(result.pagination);
      } catch (loadError) {
        if (requestId !== requestIdRef.current) {
          return;
        }

        const message = errorMessage(loadError, "加载失败");
        errorRef.current = message;
        setError(message);
        toast.error(message);
      } finally {
        if (requestId === requestIdRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [applyPagination, fetchEmailPage],
  );

  const loadLoadedPages = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    loadingRef.current = true;
    errorRef.current = "";
    setLoading(true);
    setError("");

    try {
      const firstResult = await fetchEmailPage(1);

      if (requestId !== requestIdRef.current) {
        return;
      }

      const nextTotalPages = firstResult.pagination.totalPages;
      const targetPage = Math.min(
        Math.max(pageRef.current, 1),
        Math.max(nextTotalPages, 1),
      );
      const nextEmails = [...firstResult.list];
      let latestPagination = {
        ...firstResult.pagination,
        page: targetPage,
      };

      for (let nextPage = 2; nextPage <= targetPage; nextPage += 1) {
        const result = await fetchEmailPage(nextPage);

        if (requestId !== requestIdRef.current) {
          return;
        }

        nextEmails.push(...result.list);
        latestPagination = result.pagination;
      }

      setEmails(nextEmails);
      applyPagination({
        page: targetPage,
        total: firstResult.pagination.total,
        totalPages: latestPagination.totalPages,
      });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      const message = errorMessage(loadError, "加载失败");
      errorRef.current = message;
      setError(message);
      toast.error(message);
    } finally {
      if (requestId === requestIdRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, [applyPagination, fetchEmailPage]);

  const reloadCurrentView = useCallback(async () => {
    if (isMobileViewport()) {
      await loadLoadedPages();
      return;
    }

    await loadPage(Math.max(pageRef.current, 1), "replace");
  }, [loadLoadedPages, loadPage]);

  useEffect(() => {
    void loadPage(1, "replace");
  }, [loadPage]);

  useEffect(() => {
    pageRef.current = page;
    totalPagesRef.current = totalPages;
    loadingRef.current = loading;
    errorRef.current = error;
  }, [error, loading, page, totalPages]);

  useEffect(() => {
    const node = loadMoreRef.current;

    if (!node) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || loadingRef.current || errorRef.current) {
          return;
        }

        if (pageRef.current < totalPagesRef.current) {
          void loadPage(pageRef.current + 1, "append");
        }
      },
      { rootMargin: "420px 0px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [loadPage]);

  useEffect(() => {
    function handleEmailsChanged() {
      void reloadCurrentView();
    }

    window.addEventListener(ADMIN_EMAILS_CHANGED_EVENT, handleEmailsChanged);

    return () =>
      window.removeEventListener(
        ADMIN_EMAILS_CHANGED_EVENT,
        handleEmailsChanged,
      );
  }, [reloadCurrentView]);

  function handleGameSwitch(nextGame: GameKey) {
    setGameKeyValue(nextGame);
    setGameKey(nextGame);
  }

  function handleSearch() {
    if (loadingRef.current) {
      return;
    }

    const nextKeyword = searchValue.trim();
    const nextGameKey = gameKeyValue;
    const nextBindStatus = bindStatusValue;

    if (
      nextKeyword === keyword &&
      nextGameKey === gameKey &&
      nextBindStatus === bindStatus
    ) {
      void loadPage(1, "replace");
      return;
    }

    setKeyword(nextKeyword);
    setGameKey(nextGameKey);
    setBindStatus(nextBindStatus);
  }

  function handleResetFilters() {
    if (loadingRef.current) {
      return;
    }

    setSearchValue("");
    setGameKeyValue(DEFAULT_GAME_KEY);
    setBindStatusValue("all");

    if (
      keyword === "" &&
      gameKey === DEFAULT_GAME_KEY &&
      bindStatus === "all"
    ) {
      void loadPage(1, "replace");
      return;
    }

    setKeyword("");
    setGameKey(DEFAULT_GAME_KEY);
    setBindStatus("all");
  }

  async function confirmRemoveEmail() {
    if (!deleteTarget || pendingAction !== null) {
      return;
    }

    if (isEmailLinked(deleteTarget)) {
      toast.error("该邮箱已关联账号，无法删除");
      setDeleteTarget(null);
      return;
    }

    setPendingAction({ emailId: deleteTarget.id, name: "delete" });
    setError("");

    try {
      await deleteEmail(deleteTarget.id, deleteTarget.gameKey);
      await reloadCurrentView();
      setDeleteTarget(null);
      toast.success("邮箱已删除");
    } catch (deleteError) {
      const message = errorMessage(deleteError, "删除失败");
      setError(message);
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  }

  const isInitialLoading = loading && emails.length === 0;
  const deletingId =
    pendingAction?.name === "delete" ? pendingAction.emailId : null;
  const isMutating = pendingAction !== null;

  function renderEmailActions(email: AdminEmail) {
    const linked = isEmailLinked(email);

    return (
      <div className="flex items-center justify-end gap-1">
        <Button
          asChild
          className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          size="xs"
          variant="ghost"
        >
          <Link
            href={`/emails/${email.id}/edit?game_key=${email.gameKey}`}
            scroll={false}
          >
            <Edit className="size-3.5" />
            编辑
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={`更多操作 ${email.email}`}
              className="size-7 p-0 text-muted-foreground hover:text-foreground"
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem
              className="text-xs"
              disabled={isMutating || linked}
              variant="destructive"
              onSelect={() => setDeleteTarget(email)}
            >
              {deletingId === email.id ? (
                <Spinner className="size-3.5" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              删除
            </DropdownMenuItem>
            {linked ? (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-[11px] leading-4 text-muted-foreground">
                  已关联账号，无法删除
                </div>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  const columns: StudioColumn<AdminEmail>[] = [
    {
      key: "email",
      title: "邮箱地址",
      width: 340,
      render: (email) => (
        <CopyableText
          className="max-w-[320px] font-medium text-foreground"
          label="邮箱地址"
          value={email.email}
        />
      ),
    },
    {
      key: "bindStatus",
      title: "绑定状态",
      width: 112,
      render: (email) => (
        <EmailBindStatusBadge bindStatus={email.bindStatus} />
      ),
    },
    {
      key: "boundAccountSerialNumber",
      title: "关联账号",
      width: 156,
      render: (email) => <LinkedAccountBadge email={email} showEmpty />,
    },
    {
      key: "updatedAt",
      title: "更新时间",
      width: 156,
      render: (email) => (
        <CellTooltip content={formatDate(email.updatedAt)}>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {formatDate(email.updatedAt)}
          </span>
        </CellTooltip>
      ),
    },
    {
      key: "actions",
      title: "操作",
      width: 120,
      align: "right",
      fixed: "right",
      render: (email) => renderEmailActions(email),
    },
  ];

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href="/emails/postfixes">
                <AtSign className="size-3.5" />
                后缀管理
              </Link>
            </Button>
            <Button asChild size="sm" variant="brand">
              <Link href={`/emails/new?game_key=${gameKeyValue}`}>
                <Plus className="size-3.5" />
                新建邮箱
              </Link>
            </Button>
          </>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {total} 条
          </span>
        }
        description="按游戏维护账号关联邮箱池、绑定状态与账号溯源"
        title="邮箱管理"
      />

      <div className="overflow-hidden rounded-md border border-border bg-card">
        <div className="space-y-2.5 border-b border-border bg-surface-subtle/40 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StudioSegmentedControl
              ariaLabel="选择游戏"
              options={gameOptions}
              value={gameKeyValue}
              onChange={handleGameSwitch}
            />
            <div className="flex items-center gap-1.5">
              <TableDensityToggle
                className="hidden sm:inline-flex"
                density={density}
                onChange={setDensity}
              />
              <Button
                aria-label="刷新邮箱列表"
                className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                disabled={loading}
                size="sm"
                title="刷新当前列表"
                type="button"
                variant="outline"
                onClick={() => void reloadCurrentView()}
              >
                <RefreshCw
                  className={loading ? "size-3.5 animate-spin" : "size-3.5"}
                />
                <span className="hidden sm:inline">刷新</span>
              </Button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_160px_auto]">
            <form
              className="min-w-0"
              onSubmit={(event) => {
                event.preventDefault();
                handleSearch();
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
                <Input
                  className="h-8 rounded-md bg-background pl-8 text-xs"
                  placeholder="搜索邮箱前缀或后缀..."
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                />
              </div>
            </form>

            <Select value={bindStatusValue} onValueChange={setBindStatusValue}>
              <SelectTrigger className="h-8 rounded-md bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value={String(EMAIL_BIND_STATUS.bound)}>
                  {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound]}
                </SelectItem>
                <SelectItem value={String(EMAIL_BIND_STATUS.unbound)}>
                  {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound]}
                </SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Button
                className="h-8 flex-1 px-3 text-xs sm:flex-none"
                disabled={loading}
                size="sm"
                title="筛选邮箱"
                type="button"
                variant="secondary"
                onClick={handleSearch}
              >
                {loading ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Search className="size-3.5" />
                )}
                筛选
              </Button>
              <Button
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                disabled={loading}
                size="sm"
                title="重置筛选条件"
                type="button"
                variant="outline"
                onClick={handleResetFilters}
              >
                <RotateCcw className="size-3.5" />
                重置
              </Button>
            </div>
          </div>
        </div>

        {/* Desktop Studio DataGrid */}
        <div className="hidden sm:block">
          <StudioDataTable<AdminEmail>
            columns={columns}
            data={emails}
            density={density}
            emptyText={
              <StudioEmptyState
                description="尝试调整关键词或绑定状态筛选条件"
                icon={Mail}
                title="暂无匹配邮箱"
              />
            }
            initialLoading={isInitialLoading}
            loading={loading}
            minWidth={EMAIL_TABLE_MIN_WIDTH}
            rowKey={(email) => email.id}
          />
          {total > 0 ? (
            <EmailsPagination
              loading={loading}
              page={page}
              pageSize={pageSize}
              total={total}
              totalPages={totalPages}
              onPageChange={(nextPage) => loadPage(nextPage, "replace")}
              onPageSizeChange={setPageSize}
            />
          ) : null}
        </div>

        {/* Mobile List */}
        <div className="divide-y divide-border sm:hidden">
          {isInitialLoading ? <MobileEmailSkeletons /> : null}
          {emails.map((email) => (
            <div className="p-3" key={email.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CopyableText
                    className="max-w-full text-sm font-medium text-foreground"
                    label="邮箱"
                    value={email.email}
                  />
                  <div className="mt-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                    更新 {formatDate(email.updatedAt)}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <EmailBindStatusBadge bindStatus={email.bindStatus} />
                  <LinkedAccountBadge email={email} />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[1fr_auto] gap-1.5 border-t border-border/70 pt-2.5">
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`/emails/${email.id}/edit?game_key=${email.gameKey}`}
                    scroll={false}
                  >
                    <Edit className="size-3.5" />
                    编辑
                  </Link>
                </Button>
                <Button
                  aria-label={`删除邮箱 ${email.email}`}
                  className="text-muted-foreground hover:text-destructive"
                  disabled={isMutating || isEmailLinked(email)}
                  size="icon-sm"
                  title={
                    isEmailLinked(email)
                      ? "已关联账号，无法删除"
                      : `删除邮箱 ${email.email}`
                  }
                  type="button"
                  variant="ghost"
                  onClick={() => setDeleteTarget(email)}
                >
                  {deletingId === email.id ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Trash2 className="size-3.5" />
                  )}
                </Button>
              </div>
            </div>
          ))}
          {!loading && emails.length === 0 ? (
            <StudioEmptyState
              description="当前筛选条件下没有邮箱记录"
              icon={Mail}
              title="暂无邮箱"
            />
          ) : null}
          <div
            ref={loadMoreRef}
            className="flex min-h-11 items-center justify-center py-3"
          >
            {loading && emails.length > 0 ? (
              <LoadingLine label="正在加载更多" />
            ) : emails.length > 0 && page >= totalPages ? (
              <span className="text-xs text-muted-foreground">
                已加载全部 {total} 条
              </span>
            ) : emails.length > 0 ? (
              <span className="text-xs text-muted-foreground">下滑加载更多</span>
            ) : null}
          </div>
        </div>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && deletingId === null) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive">
                <AlertTriangle className="size-4" />
              </span>
              <AlertDialogTitle className="text-base font-medium">
                删除邮箱
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              确认删除邮箱{" "}
              <span className="font-mono font-medium text-foreground">
                {deleteTarget?.email}
              </span>
              ？删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId !== null}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
              disabled={deletingId !== null}
              onClick={(event) => {
                event.preventDefault();
                void confirmRemoveEmail();
              }}
            >
              {deletingId !== null ? <Spinner className="size-3.5" /> : null}
              {deletingId !== null ? "删除中..." : "删除邮箱"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LoadingLine({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <Spinner className="size-3.5" />
      {label}
    </span>
  );
}

function MobileEmailSkeletons() {
  return Array.from({ length: 4 }).map((_, index) => (
    <div className="p-3" key={index}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2 border-t border-border/70 pt-2.5">
        <Skeleton className="h-8" />
        <Skeleton className="h-8 w-8" />
      </div>
    </div>
  ));
}

function EmailsPagination({
  loading,
  onPageChange,
  onPageSizeChange,
  page,
  pageSize,
  total,
  totalPages,
}: {
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}) {
  const safeTotalPages = Math.max(totalPages, 1);
  const pageItems = getPaginationItems(page, safeTotalPages);
  const isFirstPage = page <= 1;
  const isLastPage = page >= safeTotalPages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/40 px-3 py-2">
      <div className="font-mono text-xs tabular-nums text-muted-foreground">
        第 {page} / {safeTotalPages} 页 · 共 {total} 条
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          aria-label="上一页"
          className="size-7 p-0"
          disabled={loading || isFirstPage}
          size="icon-sm"
          title="上一页"
          type="button"
          variant="ghost"
          onClick={() => onPageChange(Math.max(page - 1, 1))}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        {pageItems.map((item, index) =>
          item === "ellipsis" ? (
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center font-mono text-xs text-muted-foreground"
              key={`ellipsis-${index}`}
            >
              ...
            </span>
          ) : (
            <Button
              aria-current={item === page ? "page" : undefined}
              className={
                item === page
                  ? "size-7 border-brand-border bg-brand-muted px-0 font-mono text-xs tabular-nums text-brand-accent hover:bg-brand-muted"
                  : "size-7 px-0 font-mono text-xs tabular-nums text-muted-foreground hover:text-foreground"
              }
              disabled={loading || item === page}
              key={item}
              size="xs"
              type="button"
              variant={item === page ? "outline" : "ghost"}
              onClick={() => onPageChange(item)}
            >
              {item}
            </Button>
          ),
        )}
        <Button
          aria-label="下一页"
          className="size-7 p-0"
          disabled={loading || isLastPage}
          size="icon-sm"
          title="下一页"
          type="button"
          variant="ghost"
          onClick={() => onPageChange(Math.min(page + 1, safeTotalPages))}
        >
          <ChevronRight className="size-3.5" />
        </Button>
        <Select
          disabled={loading}
          value={String(pageSize)}
          onValueChange={(value) => onPageSizeChange(Number(value))}
        >
          <SelectTrigger
            aria-label="每页邮箱数量"
            className="ml-1.5 h-7 w-24 rounded-md bg-background font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EMAIL_PAGE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size} 条/页
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function getPaginationItems(page: number, totalPages: number) {
  const edgePageCount = 5;

  if (totalPages <= edgePageCount + 2) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (page <= edgePageCount - 1) {
    return [1, 2, 3, 4, 5, "ellipsis", totalPages] as const;
  }

  if (page >= totalPages - (edgePageCount - 2)) {
    return [
      1,
      "ellipsis",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ] as const;
  }

  return [
    1,
    "ellipsis",
    page - 1,
    page,
    page + 1,
    "ellipsis",
    totalPages,
  ] as const;
}

function isEmailLinked(email: AdminEmail) {
  return email.boundAccountId !== undefined;
}

function LinkedAccountBadge({
  email,
  showEmpty = false,
}: {
  email: AdminEmail;
  showEmpty?: boolean;
}) {
  if (!email.boundAccountId || !email.boundAccountSerialNumber) {
    return showEmpty ? (
      <span className="font-mono text-muted-foreground/60">—</span>
    ) : null;
  }

  return (
    <Link
      className="inline-flex h-6 items-center rounded-sm border border-sky-500/30 bg-sky-500/10 px-2 font-mono text-[11px] font-medium tabular-nums text-sky-700 transition-colors hover:border-sky-500/50 hover:bg-sky-500/15 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-300 dark:hover:bg-sky-400/20"
      href={`/accounts/${email.boundAccountId}/edit?game_key=${email.gameKey}`}
      scroll={false}
      title={`查看账号 ${email.boundAccountSerialNumber}`}
    >
      {email.boundAccountSerialNumber}
    </Link>
  );
}
