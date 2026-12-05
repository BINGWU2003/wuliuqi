"use client";

import { KNOWLEDGE_SOURCE_TYPE, KNOWLEDGE_STATUS } from "@wuliuqi/types";
import type {
  ApiResponse,
  FaqItem,
  KnowledgeArticle,
  KnowledgeBase,
  KnowledgeCategory,
  KnowledgeSourceType,
  KnowledgeStatus,
} from "@wuliuqi/types";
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
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import { Input } from "@wuliuqi/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@wuliuqi/ui/components/tabs";
import { Textarea } from "@wuliuqi/ui/components/textarea";
import { preventOutsideDismiss } from "@wuliuqi/ui/lib/modal-interactions";
import {
  AlertTriangle,
  BookOpen,
  CircleHelp,
  FolderTree,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LoadingButton } from "@/components/loading-button";
import { StudioStatusBadge } from "@/components/status-badge";
import {
  CopyableText,
  StudioEmptyState,
  StudioPageHeader,
  StudioSectionPanel,
} from "@/components/studio-primitives";
import { errorMessage } from "@/lib/feedback";

type KnowledgeState = {
  bases: KnowledgeBase[];
  categories: KnowledgeCategory[];
  articles: KnowledgeArticle[];
  faqs: FaqItem[];
};

type ContentType = KnowledgeSourceType;
type KnowledgeContentItem = KnowledgeArticle | FaqItem;
type ContentTarget = {
  type: ContentType;
  item: KnowledgeContentItem;
};
type EditingContent = ContentTarget;
type DeleteTarget = ContentTarget;
type PendingActionName =
  | "create-base"
  | "create-category"
  | "create-article"
  | "create-faq"
  | "update"
  | "publish"
  | "reindex"
  | "delete"
  | "delete-category";
type PendingAction = {
  name: PendingActionName;
  sourceId?: string;
  sourceType?: ContentType;
};
type MutateMessages = {
  failure: string;
  success: string;
};
type CreateSubmitAction = (formData: FormData) => Promise<boolean>;
type ContentFilters = {
  categoryId: string;
  query: string;
};

const initialState: KnowledgeState = {
  bases: [],
  categories: [],
  articles: [],
  faqs: [],
};
const initialContentFilters: ContentFilters = {
  categoryId: "__all",
  query: "",
};

async function requestJson<T>(
  url: string,
  init: RequestInit & { body?: BodyInit | null } = {},
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const payload = (await response.json()) as ApiResponse<T>;

  if (!payload.success) {
    throw new Error(payload.error.message);
  }

  return payload.data;
}

function contentTypeLabel(type: ContentType) {
  return type === KNOWLEDGE_SOURCE_TYPE.article ? "文章" : "FAQ";
}

function isPendingAction(
  pendingAction: PendingAction | null,
  name: PendingActionName,
  sourceType?: ContentType,
  sourceId?: string,
) {
  if (!pendingAction || pendingAction.name !== name) {
    return false;
  }

  if (sourceType && pendingAction.sourceType !== sourceType) {
    return false;
  }

  if (sourceId && pendingAction.sourceId !== sourceId) {
    return false;
  }

  return true;
}

function getKnowledgeStatusTone(status: string) {
  if (status === KNOWLEDGE_STATUS.published || status === "indexed") {
    return "emerald" as const;
  }
  if (status === KNOWLEDGE_STATUS.draft || status === "pending") {
    return "amber" as const;
  }
  if (status === "failed" || status === "error") {
    return "red" as const;
  }
  return "neutral" as const;
}

export function KnowledgePage() {
  const [state, setState] = useState<KnowledgeState>(initialState);
  const [selectedBaseId, setSelectedBaseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const pendingActionRef = useRef<PendingAction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [categoryDeleteTarget, setCategoryDeleteTarget] =
    useState<KnowledgeCategory | null>(null);
  const [editing, setEditing] = useState<EditingContent | null>(null);
  const [articleFilters, setArticleFilters] = useState<ContentFilters>(
    initialContentFilters,
  );
  const [faqFilters, setFaqFilters] = useState<ContentFilters>(
    initialContentFilters,
  );
  const isMutating = pendingAction !== null;
  const selectedBase = useMemo(
    () => state.bases.find((base) => base.id === selectedBaseId),
    [selectedBaseId, state.bases],
  );
  const filteredArticles = useMemo(
    () => filterArticles(state.articles, articleFilters),
    [articleFilters, state.articles],
  );
  const filteredFaqs = useMemo(
    () => filterFaqs(state.faqs, faqFilters),
    [faqFilters, state.faqs],
  );

  async function loadBases() {
    setLoading(true);

    try {
      const bases = await requestJson<KnowledgeBase[]>("/api/knowledge/bases");
      setState((current) => ({ ...current, bases }));
      setSelectedBaseId((current) => current || bases[0]?.id || "");
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载失败"));
    } finally {
      setLoading(false);
    }
  }

  async function loadBaseChildren(baseId: string) {
    if (!baseId) {
      return;
    }

    setLoading(true);

    try {
      const [categories, articles, faqs] = await Promise.all([
        requestJson<KnowledgeCategory[]>(
          `/api/knowledge/bases/${baseId}/categories`,
        ),
        requestJson<KnowledgeArticle[]>(
          `/api/knowledge/bases/${baseId}/articles`,
        ),
        requestJson<FaqItem[]>(`/api/knowledge/bases/${baseId}/faqs`),
      ]);
      setState((current) => ({ ...current, categories, articles, faqs }));
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载失败"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBases();
  }, []);

  useEffect(() => {
    setArticleFilters(initialContentFilters);
    setFaqFilters(initialContentFilters);
    void loadBaseChildren(selectedBaseId);
  }, [selectedBaseId]);

  async function createBase(formData: FormData) {
    return mutate(
      { name: "create-base" },
      async () => {
        await requestJson<KnowledgeBase>("/api/knowledge/bases", {
          method: "POST",
          body: JSON.stringify({
            name: String(formData.get("name") ?? ""),
            slug: String(formData.get("slug") ?? ""),
            description: String(formData.get("description") ?? ""),
            status: KNOWLEDGE_STATUS.published,
            visibility: "public",
          }),
        });
        await loadBases();
      },
      { failure: "创建知识库失败", success: "知识库已创建" },
    );
  }

  async function createCategory(formData: FormData) {
    if (!selectedBaseId) {
      return false;
    }

    return mutate(
      { name: "create-category" },
      async () => {
        await requestJson<KnowledgeCategory>(
          `/api/knowledge/bases/${selectedBaseId}/categories`,
          {
            method: "POST",
            body: JSON.stringify({
              name: String(formData.get("name") ?? ""),
              slug: String(formData.get("slug") ?? ""),
              description: String(formData.get("description") ?? ""),
              sortOrder: Number(formData.get("sortOrder") || 0),
            }),
          },
        );
        await loadBaseChildren(selectedBaseId);
      },
      { failure: "创建分类失败", success: "分类已创建" },
    );
  }

  async function createArticle(formData: FormData) {
    if (!selectedBaseId) {
      return false;
    }

    return mutate(
      { name: "create-article" },
      async () => {
        await requestJson<KnowledgeArticle>(
          `/api/knowledge/bases/${selectedBaseId}/articles`,
          {
            method: "POST",
            body: JSON.stringify({
              categoryId: cleanCategoryId(formData.get("categoryId")),
              title: String(formData.get("title") ?? ""),
              slug: String(formData.get("slug") ?? ""),
              excerpt: String(formData.get("excerpt") ?? ""),
              content: String(formData.get("content") ?? ""),
              status: String(formData.get("status") ?? KNOWLEDGE_STATUS.draft),
              tags: String(formData.get("tags") ?? ""),
              sortOrder: Number(formData.get("sortOrder") || 0),
            }),
          },
        );
        await loadBaseChildren(selectedBaseId);
      },
      { failure: "创建文章失败", success: "文章已创建" },
    );
  }

  async function createFaq(formData: FormData) {
    if (!selectedBaseId) {
      return false;
    }

    return mutate(
      { name: "create-faq" },
      async () => {
        await requestJson<FaqItem>(
          `/api/knowledge/bases/${selectedBaseId}/faqs`,
          {
            method: "POST",
            body: JSON.stringify({
              categoryId: cleanCategoryId(formData.get("categoryId")),
              question: String(formData.get("question") ?? ""),
              answer: String(formData.get("answer") ?? ""),
              aliases: String(formData.get("aliases") ?? ""),
              status: String(formData.get("status") ?? KNOWLEDGE_STATUS.draft),
              tags: String(formData.get("tags") ?? ""),
              sortOrder: Number(formData.get("sortOrder") || 0),
            }),
          },
        );
        await loadBaseChildren(selectedBaseId);
      },
      { failure: "创建 FAQ 失败", success: "FAQ 已创建" },
    );
  }

  async function updateContent(
    editingContent: EditingContent,
    formData: FormData,
  ) {
    const typeLabel = contentTypeLabel(editingContent.type);

    await mutate(
      {
        name: "update",
        sourceId: editingContent.item.id,
        sourceType: editingContent.type,
      },
      async () => {
        await requestJson<KnowledgeContentItem>(
          contentUrl(editingContent.type, editingContent.item.id),
          {
            method: "PATCH",
            body: JSON.stringify(contentPayload(editingContent.type, formData)),
          },
        );
        await loadBaseChildren(selectedBaseId);
        setEditing(null);
      },
      { failure: `更新${typeLabel}失败`, success: `${typeLabel}已保存` },
    );
  }

  async function publishContent(sourceType: ContentType, sourceId: string) {
    const typeLabel = contentTypeLabel(sourceType);

    await mutate(
      { name: "publish", sourceId, sourceType },
      async () => {
        await requestJson<KnowledgeContentItem>(
          contentUrl(sourceType, sourceId),
          {
            method: "PATCH",
            body: JSON.stringify({ status: KNOWLEDGE_STATUS.published }),
          },
        );
        await loadBaseChildren(selectedBaseId);
      },
      { failure: `发布${typeLabel}失败`, success: `${typeLabel}已发布` },
    );
  }

  async function reindex(sourceType: ContentType, sourceId: string) {
    const typeLabel = contentTypeLabel(sourceType);

    await mutate(
      { name: "reindex", sourceId, sourceType },
      async () => {
        await requestJson(`/api/knowledge/index/${sourceType}/${sourceId}`, {
          method: "POST",
        });
        await loadBaseChildren(selectedBaseId);
      },
      {
        failure: `重建${typeLabel}索引失败`,
        success: `${typeLabel}索引已重建`,
      },
    );
  }

  async function confirmDelete() {
    if (!deleteTarget) {
      return;
    }

    const activeTarget = deleteTarget;
    const typeLabel = contentTypeLabel(activeTarget.type);

    await mutate(
      {
        name: "delete",
        sourceId: activeTarget.item.id,
        sourceType: activeTarget.type,
      },
      async () => {
        await requestJson(
          contentUrl(activeTarget.type, activeTarget.item.id),
          {
            method: "DELETE",
          },
        );
        setDeleteTarget(null);
        await loadBaseChildren(selectedBaseId);
      },
      { failure: `删除${typeLabel}失败`, success: `${typeLabel}已删除` },
    );
  }

  function requestDeleteCategory(category: KnowledgeCategory) {
    const counts = categoryBindingCounts(
      category.id,
      state.articles,
      state.faqs,
    );

    if (counts.articles > 0 || counts.faqs > 0) {
      toast.error(categoryBindingMessage(counts));
      return;
    }

    setCategoryDeleteTarget(category);
  }

  async function confirmDeleteCategory() {
    if (!categoryDeleteTarget) {
      return;
    }

    const activeTarget = categoryDeleteTarget;

    await mutate(
      { name: "delete-category", sourceId: activeTarget.id },
      async () => {
        await requestJson(`/api/knowledge/categories/${activeTarget.id}`, {
          method: "DELETE",
        });
        setCategoryDeleteTarget(null);
        setArticleFilters(initialContentFilters);
        setFaqFilters(initialContentFilters);
        await loadBaseChildren(selectedBaseId);
      },
      { failure: "删除分类失败", success: "分类已删除" },
    );
  }

  async function mutate(
    action: PendingAction,
    task: () => Promise<void>,
    messages: MutateMessages,
  ) {
    if (pendingActionRef.current) {
      return false;
    }

    pendingActionRef.current = action;
    setPendingAction(action);

    try {
      await task();
      toast.success(messages.success);
      return true;
    } catch (mutateError) {
      toast.error(errorMessage(mutateError, messages.failure));
      return false;
    } finally {
      pendingActionRef.current = null;
      setPendingAction(null);
    }
  }

  function handleCreateSubmit(
    event: FormEvent<HTMLFormElement>,
    submit: CreateSubmitAction,
  ) {
    event.preventDefault();

    if (pendingActionRef.current) {
      return;
    }

    const form = event.currentTarget;
    void submit(new FormData(form)).then((success) => {
      if (success) {
        form.reset();
      }
    });
  }

  const creatingBase = isPendingAction(pendingAction, "create-base");
  const creatingCategory = isPendingAction(pendingAction, "create-category");
  const creatingArticle = isPendingAction(pendingAction, "create-article");
  const creatingFaq = isPendingAction(pendingAction, "create-faq");
  const editingSaving = editing
    ? isPendingAction(pendingAction, "update", editing.type, editing.item.id)
    : false;
  const deletePending = deleteTarget
    ? isPendingAction(
        pendingAction,
        "delete",
        deleteTarget.type,
        deleteTarget.item.id,
      )
    : false;
  const categoryDeletePending = categoryDeleteTarget
    ? isPendingAction(
        pendingAction,
        "delete-category",
        undefined,
        categoryDeleteTarget.id,
      )
    : false;
  const deleteTypeLabel = deleteTarget
    ? contentTypeLabel(deleteTarget.type)
    : "内容";
  const deleteTitle = deleteTarget ? contentTitle(deleteTarget.item) : "";

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <LoadingButton
            className="h-8 text-xs"
            disabled={isMutating}
            loading={loading}
            loadingLabel="刷新中..."
            size="sm"
            variant="outline"
            onClick={loadBases}
          >
            <RefreshCw className="size-3.5" />
            刷新
          </LoadingButton>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {state.bases.length} 个知识库
          </span>
        }
        description="管理买家帮助中心知识库、分类目录、Markdown 文章、FAQ 与 RAG 向量索引"
        title="知识库"
      />

      <StudioSectionPanel
        bodyClassName="grid gap-4 lg:grid-cols-[minmax(260px,360px)_1fr]"
        description="切换当前工作知识库，或创建新的帮助中心知识库"
        title="知识库配置"
      >
        <div className="space-y-3">
          <Select value={selectedBaseId} onValueChange={setSelectedBaseId}>
            <SelectTrigger className="h-8 bg-background text-xs">
              <SelectValue placeholder="选择知识库" />
            </SelectTrigger>
            <SelectContent>
              {state.bases.map((base) => (
                <SelectItem key={base.id} value={base.id}>
                  {base.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedBase ? (
            <div className="rounded-md border border-border bg-surface-subtle/50 p-3 text-xs">
              <div className="font-medium text-foreground">
                {selectedBase.name}
              </div>
              <div className="mt-1">
                <CopyableText
                  className="text-[11px] text-muted-foreground"
                  label="路径"
                  value={`/kb/${selectedBase.slug}`}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge
                  className="rounded-sm border-border bg-card font-mono text-[11px] font-normal text-muted-foreground"
                  variant="outline"
                >
                  {selectedBase.visibility}
                </Badge>
                <StudioStatusBadge
                  tone={getKnowledgeStatusTone(selectedBase.status)}
                >
                  {selectedBase.status}
                </StudioStatusBadge>
              </div>
            </div>
          ) : null}
        </div>

        <form
          aria-busy={creatingBase}
          className="grid gap-2.5 sm:grid-cols-2"
          onSubmit={(event) => handleCreateSubmit(event, createBase)}
        >
          <Input
            className="h-8 bg-background text-xs"
            name="name"
            placeholder="知识库名称，如 买家帮助中心"
          />
          <Input
            className="h-8 bg-background font-mono text-xs"
            name="slug"
            placeholder="路径标识，如 buyer-help"
          />
          <Input
            className="h-8 bg-background text-xs sm:col-span-2"
            name="description"
            placeholder="描述（可选）"
          />
          <LoadingButton
            className="h-8 sm:col-span-2 sm:w-fit"
            disabled={isMutating}
            loading={creatingBase}
            loadingLabel="新建中..."
            size="sm"
            type="submit"
            variant="brand"
          >
            <Plus className="size-3.5" />
            新建知识库
          </LoadingButton>
        </form>
      </StudioSectionPanel>

      <Tabs defaultValue="categories">
        <TabsList className="grid h-9 w-full grid-cols-3 border border-border bg-surface-subtle p-0.5 sm:inline-grid sm:w-auto">
          <TabsTrigger className="gap-1.5 text-xs" value="categories">
            <FolderTree className="size-3.5" />
            分类
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {state.categories.length}
            </span>
          </TabsTrigger>
          <TabsTrigger className="gap-1.5 text-xs" value="articles">
            <BookOpen className="size-3.5" />
            文章
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {state.articles.length}
            </span>
          </TabsTrigger>
          <TabsTrigger className="gap-1.5 text-xs" value="faqs">
            <CircleHelp className="size-3.5" />
            FAQ
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {state.faqs.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent className="mt-3" value="categories">
          <StudioSectionPanel
            bodyClassName="grid gap-4 lg:grid-cols-[340px_1fr]"
            title="分类管理"
          >
            <form
              aria-busy={creatingCategory}
              className="space-y-2.5 rounded-md border border-border bg-surface-subtle/30 p-3.5"
              onSubmit={(event) => handleCreateSubmit(event, createCategory)}
            >
              <div className="text-xs font-medium text-foreground">
                新建分类
              </div>
              <Input
                className="h-8 bg-background text-xs"
                name="name"
                placeholder="分类名称"
              />
              <Input
                className="h-8 bg-background font-mono text-xs"
                name="slug"
                placeholder="路径标识，如 login"
              />
              <Input
                className="h-8 bg-background text-xs"
                name="description"
                placeholder="分类描述"
              />
              <Input
                className="h-8 bg-background font-mono text-xs tabular-nums"
                name="sortOrder"
                placeholder="排序值"
                type="number"
              />
              <LoadingButton
                className="h-8 w-full"
                disabled={isMutating || !selectedBaseId}
                loading={creatingCategory}
                loadingLabel="新建中..."
                size="sm"
                type="submit"
                variant="brand"
              >
                <Plus className="size-3.5" />
                新建分类
              </LoadingButton>
            </form>

            <div className="space-y-2">
              {state.categories.length === 0 ? (
                <StudioEmptyState icon={FolderTree} title="暂无分类" />
              ) : (
                state.categories.map((category) => (
                  <div
                    className="rounded-md border border-border bg-background p-3 transition-colors hover:border-border-strong"
                    key={category.id}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-foreground">
                          {category.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                          <span>{category.slug}</span>
                          <span>·</span>
                          <span>排序 {category.sortOrder}</span>
                        </div>
                      </div>
                      <Button
                        aria-label={`删除分类 ${category.name}`}
                        className="size-7 text-muted-foreground hover:text-destructive"
                        disabled={isMutating}
                        size="icon-sm"
                        title={`删除分类 ${category.name}`}
                        type="button"
                        variant="ghost"
                        onClick={() => requestDeleteCategory(category)}
                      >
                        {isPendingAction(
                          pendingAction,
                          "delete-category",
                          undefined,
                          category.id,
                        ) ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </Button>
                    </div>
                    {category.description ? (
                      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                        {category.description}
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </StudioSectionPanel>
        </TabsContent>

        <TabsContent className="mt-3" value="articles">
          <StudioSectionPanel
            bodyClassName="grid gap-4 lg:grid-cols-[400px_1fr]"
            title="文章管理"
          >
            <form
              aria-busy={creatingArticle}
              className="space-y-2.5 rounded-md border border-border bg-surface-subtle/30 p-3.5"
              onSubmit={(event) => handleCreateSubmit(event, createArticle)}
            >
              <div className="text-xs font-medium text-foreground">
                新建文章
              </div>
              <Input
                className="h-8 bg-background text-xs"
                name="title"
                placeholder="文章标题"
              />
              <Input
                className="h-8 bg-background font-mono text-xs"
                name="slug"
                placeholder="路径标识，如 login-failed"
              />
              <CategorySelect categories={state.categories} />
              <Input
                className="h-8 bg-background text-xs"
                name="excerpt"
                placeholder="摘要"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  className="h-8 bg-background text-xs"
                  name="tags"
                  placeholder="标签（逗号分隔）"
                />
                <Input
                  className="h-8 bg-background font-mono text-xs tabular-nums"
                  name="sortOrder"
                  placeholder="排序值"
                  type="number"
                />
              </div>
              <StatusSelect />
              <Textarea
                className="min-h-52 bg-background font-mono text-xs leading-5"
                name="content"
                placeholder="Markdown 正文内容..."
              />
              <LoadingButton
                className="h-8 w-full"
                disabled={isMutating || !selectedBaseId}
                loading={creatingArticle}
                loadingLabel="新建中..."
                size="sm"
                type="submit"
                variant="brand"
              >
                <Plus className="size-3.5" />
                新建文章
              </LoadingButton>
            </form>

            <div className="space-y-3">
              <ContentFilterToolbar
                categories={state.categories}
                filters={articleFilters}
                placeholder="搜索标题、摘要或正文..."
                totalCount={state.articles.length}
                visibleCount={filteredArticles.length}
                onChange={setArticleFilters}
              />
              <ContentList
                emptyMessage={
                  state.articles.length === 0 ? "暂无文章" : "没有匹配的文章"
                }
                items={filteredArticles}
                pendingAction={pendingAction}
                type={KNOWLEDGE_SOURCE_TYPE.article}
                onDelete={(type, item) => setDeleteTarget({ type, item })}
                onEdit={(type, item) => setEditing({ type, item })}
                onPublish={publishContent}
                onReindex={reindex}
              />
            </div>
          </StudioSectionPanel>
        </TabsContent>

        <TabsContent className="mt-3" value="faqs">
          <StudioSectionPanel
            bodyClassName="grid gap-4 lg:grid-cols-[400px_1fr]"
            title="FAQ 管理"
          >
            <form
              aria-busy={creatingFaq}
              className="space-y-2.5 rounded-md border border-border bg-surface-subtle/30 p-3.5"
              onSubmit={(event) => handleCreateSubmit(event, createFaq)}
            >
              <div className="text-xs font-medium text-foreground">
                新建 FAQ
              </div>
              <Input
                className="h-8 bg-background text-xs"
                name="question"
                placeholder="问题"
              />
              <CategorySelect categories={state.categories} />
              <Input
                className="h-8 bg-background text-xs"
                name="aliases"
                placeholder="相似问法，用逗号分隔"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  className="h-8 bg-background text-xs"
                  name="tags"
                  placeholder="标签（逗号分隔）"
                />
                <Input
                  className="h-8 bg-background font-mono text-xs tabular-nums"
                  name="sortOrder"
                  placeholder="排序值"
                  type="number"
                />
              </div>
              <StatusSelect />
              <Textarea
                className="min-h-40 bg-background text-xs leading-5"
                name="answer"
                placeholder="标准答案..."
              />
              <LoadingButton
                className="h-8 w-full"
                disabled={isMutating || !selectedBaseId}
                loading={creatingFaq}
                loadingLabel="新建中..."
                size="sm"
                type="submit"
                variant="brand"
              >
                <Plus className="size-3.5" />
                新建 FAQ
              </LoadingButton>
            </form>

            <div className="space-y-3">
              <ContentFilterToolbar
                categories={state.categories}
                filters={faqFilters}
                placeholder="搜索问题或答案..."
                totalCount={state.faqs.length}
                visibleCount={filteredFaqs.length}
                onChange={setFaqFilters}
              />
              <ContentList
                emptyMessage={
                  state.faqs.length === 0 ? "暂无 FAQ" : "没有匹配的 FAQ"
                }
                items={filteredFaqs}
                pendingAction={pendingAction}
                type={KNOWLEDGE_SOURCE_TYPE.faq}
                onDelete={(type, item) => setDeleteTarget({ type, item })}
                onEdit={(type, item) => setEditing({ type, item })}
                onPublish={publishContent}
                onReindex={reindex}
              />
            </div>
          </StudioSectionPanel>
        </TabsContent>
      </Tabs>

      <KnowledgeEditSheet
        categories={state.categories}
        editing={editing}
        saving={editingSaving}
        onClose={() => setEditing(null)}
        onSubmit={updateContent}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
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
                删除{deleteTypeLabel}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              确认删除{deleteTypeLabel}“{deleteTitle}”？删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePending}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
              disabled={deletePending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deletePending ? <Spinner className="size-3.5" /> : null}
              {deletePending ? "删除中..." : `删除${deleteTypeLabel}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(categoryDeleteTarget)}
        onOpenChange={(open) => {
          if (!open && !categoryDeletePending) {
            setCategoryDeleteTarget(null);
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
                删除分类
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              确认删除分类“{categoryDeleteTarget?.name ?? ""}”？删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={categoryDeletePending}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
              disabled={categoryDeletePending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteCategory();
              }}
            >
              {categoryDeletePending ? <Spinner className="size-3.5" /> : null}
              {categoryDeletePending ? "删除中..." : "删除分类"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function contentUrl(type: ContentType, id: string) {
  return type === KNOWLEDGE_SOURCE_TYPE.article
    ? `/api/knowledge/articles/${id}`
    : `/api/knowledge/faqs/${id}`;
}

function contentPayload(type: ContentType, formData: FormData) {
  if (type === KNOWLEDGE_SOURCE_TYPE.article) {
    return {
      categoryId: cleanCategoryId(formData.get("categoryId")),
      title: formValue(formData, "title"),
      slug: formValue(formData, "slug"),
      excerpt: formValue(formData, "excerpt"),
      content: formValue(formData, "content"),
      status: formValue(formData, "status"),
      tags: formValue(formData, "tags"),
      sortOrder: Number(formData.get("sortOrder") || 0),
    };
  }

  return {
    categoryId: cleanCategoryId(formData.get("categoryId")),
    question: formValue(formData, "question"),
    answer: formValue(formData, "answer"),
    aliases: formValue(formData, "aliases"),
    status: formValue(formData, "status"),
    tags: formValue(formData, "tags"),
    sortOrder: Number(formData.get("sortOrder") || 0),
  };
}

function formValue(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function categoryBindingCounts(
  categoryId: string,
  articles: KnowledgeArticle[],
  faqs: FaqItem[],
) {
  return {
    articles: articles.filter((article) => article.categoryId === categoryId)
      .length,
    faqs: faqs.filter((faq) => faq.categoryId === categoryId).length,
  };
}

function categoryBindingMessage(counts: { articles: number; faqs: number }) {
  return `该分类下还有 ${counts.articles} 篇文章、${counts.faqs} 个 FAQ，请先迁移到其他分类或改为未分类后再删除`;
}

function normalizeQuery(query: string) {
  return query.trim().toLowerCase();
}

function matchesCategoryFilter(
  item: KnowledgeContentItem,
  categoryId: string,
) {
  if (categoryId === "__all") {
    return true;
  }

  if (categoryId === "__none") {
    return !item.categoryId;
  }

  return item.categoryId === categoryId;
}

function containsQuery(
  fields: Array<string | null | undefined>,
  query: string,
) {
  const normalizedQuery = normalizeQuery(query);

  if (!normalizedQuery) {
    return true;
  }

  return fields.some((field) =>
    String(field ?? "")
      .toLowerCase()
      .includes(normalizedQuery),
  );
}

function filterArticles(
  articles: KnowledgeArticle[],
  filters: ContentFilters,
) {
  return articles.filter(
    (article) =>
      matchesCategoryFilter(article, filters.categoryId) &&
      containsQuery(
        [article.title, article.excerpt, article.content],
        filters.query,
      ),
  );
}

function filterFaqs(faqs: FaqItem[], filters: ContentFilters) {
  return faqs.filter(
    (faq) =>
      matchesCategoryFilter(faq, filters.categoryId) &&
      containsQuery([faq.question, faq.answer], filters.query),
  );
}

function contentTitle(item: KnowledgeContentItem) {
  return "title" in item ? item.title : item.question;
}

function contentSubtitle(item: KnowledgeContentItem) {
  return "slug" in item ? item.slug : item.answer;
}

function CategorySelect({
  categories,
  defaultValue = "__none",
}: {
  categories: KnowledgeCategory[];
  defaultValue?: string;
}) {
  return (
    <Select defaultValue={defaultValue} name="categoryId">
      <SelectTrigger className="h-8 bg-background text-xs">
        <SelectValue placeholder="选择分类，可不选" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none">不选择分类</SelectItem>
        {categories.map((category) => (
          <SelectItem key={category.id} value={category.id}>
            {category.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function cleanCategoryId(value: FormDataEntryValue | null) {
  const categoryId = String(value ?? "");

  return categoryId && categoryId !== "__none" ? categoryId : undefined;
}

function ContentFilterToolbar({
  categories,
  filters,
  onChange,
  placeholder,
  totalCount,
  visibleCount,
}: {
  categories: KnowledgeCategory[];
  filters: ContentFilters;
  onChange: (filters: ContentFilters) => void;
  placeholder: string;
  totalCount: number;
  visibleCount: number;
}) {
  const hasFilters =
    filters.query.trim().length > 0 || filters.categoryId !== "__all";

  function updateFilter(nextFilters: Partial<ContentFilters>) {
    onChange({ ...filters, ...nextFilters });
  }

  return (
    <div className="rounded-md border border-border bg-surface-subtle/40 p-2.5">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_168px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 bg-background pl-8 text-xs"
            placeholder={placeholder}
            value={filters.query}
            onChange={(event) => updateFilter({ query: event.target.value })}
          />
        </div>
        <Select
          value={filters.categoryId}
          onValueChange={(categoryId) => updateFilter({ categoryId })}
        >
          <SelectTrigger className="h-8 bg-background text-xs">
            <SelectValue placeholder="全部分类" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">全部分类</SelectItem>
            <SelectItem value="__none">未分类</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters ? (
          <Button
            className="h-8 text-xs"
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onChange(initialContentFilters)}
          >
            <X className="size-3.5" />
            清空
          </Button>
        ) : null}
      </div>
      <div className="mt-2 font-mono text-[11px] tabular-nums text-muted-foreground">
        显示 {visibleCount} / {totalCount}
      </div>
    </div>
  );
}

function StatusSelect({
  defaultValue = KNOWLEDGE_STATUS.draft,
}: {
  defaultValue?: KnowledgeStatus;
}) {
  return (
    <Select defaultValue={defaultValue} name="status">
      <SelectTrigger className="h-8 bg-background text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={KNOWLEDGE_STATUS.draft}>草稿</SelectItem>
        <SelectItem value={KNOWLEDGE_STATUS.published}>发布并索引</SelectItem>
        <SelectItem value={KNOWLEDGE_STATUS.archived}>归档</SelectItem>
      </SelectContent>
    </Select>
  );
}

function ContentList({
  emptyMessage = "暂无内容",
  items,
  onDelete,
  onEdit,
  onPublish,
  onReindex,
  pendingAction,
  type,
}: {
  emptyMessage?: string;
  items: KnowledgeContentItem[];
  onDelete: (type: ContentType, item: KnowledgeContentItem) => void;
  onEdit: (type: ContentType, item: KnowledgeContentItem) => void;
  onPublish: (type: ContentType, id: string) => Promise<void>;
  onReindex: (type: ContentType, id: string) => Promise<void>;
  pendingAction: PendingAction | null;
  type: ContentType;
}) {
  const typeLabel = contentTypeLabel(type);
  const isMutating = pendingAction !== null;

  return (
    <div className="space-y-2">
      {items.length === 0 ? (
        <StudioEmptyState
          className="rounded-md border border-dashed border-border"
          icon={type === KNOWLEDGE_SOURCE_TYPE.article ? BookOpen : CircleHelp}
          title={emptyMessage}
        />
      ) : null}
      {items.map((item) => {
        const title = contentTitle(item);
        const subtitle = contentSubtitle(item);
        const publishing = isPendingAction(
          pendingAction,
          "publish",
          type,
          item.id,
        );
        const reindexing = isPendingAction(
          pendingAction,
          "reindex",
          type,
          item.id,
        );
        const deleting = isPendingAction(
          pendingAction,
          "delete",
          type,
          item.id,
        );

        return (
          <div
            className="rounded-md border border-border bg-background p-3 transition-colors hover:border-border-strong"
            key={item.id}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-foreground">
                  {title}
                </div>
                <div className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                  {subtitle}
                </div>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <Button
                  aria-label={`编辑${typeLabel}`}
                  className="size-7 text-muted-foreground hover:text-foreground"
                  disabled={isMutating}
                  size="icon-sm"
                  title={`编辑${typeLabel}`}
                  type="button"
                  variant="ghost"
                  onClick={() => onEdit(type, item)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                {item.status === KNOWLEDGE_STATUS.draft ? (
                  <Button
                    aria-label={`发布${typeLabel}`}
                    className="size-7 text-muted-foreground hover:text-brand-accent"
                    disabled={isMutating}
                    size="icon-sm"
                    title={`发布${typeLabel}`}
                    type="button"
                    variant="ghost"
                    onClick={() => onPublish(type, item.id)}
                  >
                    {publishing ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <Rocket className="size-3.5" />
                    )}
                  </Button>
                ) : null}
                <Button
                  aria-label={`重建${typeLabel}索引`}
                  className="size-7 text-muted-foreground hover:text-foreground"
                  disabled={isMutating}
                  size="icon-sm"
                  title={`重建${typeLabel}索引`}
                  type="button"
                  variant="ghost"
                  onClick={() => onReindex(type, item.id)}
                >
                  {reindexing ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                </Button>
                <Button
                  aria-label={`删除${typeLabel}`}
                  className="size-7 text-muted-foreground hover:text-destructive"
                  disabled={isMutating}
                  size="icon-sm"
                  title={`删除${typeLabel}`}
                  type="button"
                  variant="ghost"
                  onClick={() => onDelete(type, item)}
                >
                  {deleting ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Trash2 className="size-3.5" />
                  )}
                </Button>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <StudioStatusBadge tone={getKnowledgeStatusTone(item.status)}>
                {item.status}
              </StudioStatusBadge>
              <StudioStatusBadge
                tone={getKnowledgeStatusTone(item.indexStatus)}
              >
                索引: {item.indexStatus}
              </StudioStatusBadge>
              {item.indexError ? (
                <StudioStatusBadge
                  className="max-w-full truncate"
                  tone="red"
                >
                  {item.indexError}
                </StudioStatusBadge>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KnowledgeEditSheet({
  categories,
  editing,
  onClose,
  onSubmit,
  saving,
}: {
  categories: KnowledgeCategory[];
  editing: EditingContent | null;
  onClose: () => void;
  onSubmit: (editing: EditingContent, formData: FormData) => Promise<void>;
  saving: boolean;
}) {
  const [localSaving, setLocalSaving] = useState(false);

  useEffect(() => {
    setLocalSaving(false);
  }, [editing?.item.id, editing?.type]);

  if (!editing) {
    return null;
  }

  const activeEditing = editing;
  const typeLabel =
    activeEditing.type === KNOWLEDGE_SOURCE_TYPE.article ? "文章" : "FAQ";
  const submitting = saving || localSaving;

  async function submit(formData: FormData) {
    if (submitting) {
      return;
    }

    setLocalSaving(true);

    try {
      await onSubmit(activeEditing, formData);
    } finally {
      setLocalSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    void submit(new FormData(event.currentTarget));
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !submitting) {
          onClose();
        }
      }}
    >
      <SheetContent
        className="flex h-[100dvh] w-full max-w-none flex-col gap-0 border-l border-border bg-background p-0 sm:max-w-2xl"
        side="right"
        onFocusOutside={preventOutsideDismiss}
        onInteractOutside={preventOutsideDismiss}
        onPointerDownOutside={preventOutsideDismiss}
      >
        <form
          aria-busy={submitting}
          className="flex min-h-0 flex-1 flex-col"
          key={`${activeEditing.type}-${activeEditing.item.id}`}
          onSubmit={handleSubmit}
        >
          <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <SheetTitle className="truncate text-sm font-medium text-foreground">
                编辑{typeLabel}
              </SheetTitle>
              <Badge
                className="rounded-sm border-border bg-surface-subtle font-mono text-[11px] font-normal text-muted-foreground"
                variant="outline"
              >
                {activeEditing.type}
              </Badge>
            </div>
            <SheetDescription className="sr-only">
              编辑知识库内容。
            </SheetDescription>
            <Button
              aria-label="关闭编辑"
              className="size-8 text-muted-foreground hover:text-foreground"
              disabled={submitting}
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={() => {
                if (!submitting) {
                  onClose();
                }
              }}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="studio-scrollbar grid flex-1 content-start gap-3 overflow-y-auto p-4 sm:grid-cols-2 sm:p-5">
            {activeEditing.type === KNOWLEDGE_SOURCE_TYPE.article ? (
              <ArticleEditFields
                article={activeEditing.item as KnowledgeArticle}
                categories={categories}
              />
            ) : (
              <FaqEditFields
                categories={categories}
                faq={activeEditing.item as FaqItem}
              />
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-sidebar px-4 py-3 sm:px-5">
            <Button
              disabled={submitting}
              size="sm"
              title="取消编辑"
              type="button"
              variant="outline"
              onClick={() => {
                if (!submitting) {
                  onClose();
                }
              }}
            >
              取消
            </Button>
            <LoadingButton
              loading={submitting}
              loadingLabel="保存中..."
              size="sm"
              title="保存编辑"
              type="submit"
              variant="brand"
            >
              <Save className="size-3.5" />
              保存更改
            </LoadingButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function ArticleEditFields({
  article,
  categories,
}: {
  article: KnowledgeArticle;
  categories: KnowledgeCategory[];
}) {
  return (
    <>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">文章标题</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={article.title}
          name="title"
          placeholder="文章标题"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">路径标识</span>
        <Input
          className="h-8 bg-card font-mono text-xs"
          defaultValue={article.slug}
          name="slug"
          placeholder="路径标识，如 login-failed"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">所属分类</span>
        <CategorySelect
          categories={categories}
          defaultValue={article.categoryId ?? "__none"}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">摘要</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={article.excerpt ?? ""}
          name="excerpt"
          placeholder="摘要"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">标签</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={article.tags.join(", ")}
          name="tags"
          placeholder="标签，用逗号分隔"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">排序值</span>
        <Input
          className="h-8 bg-card font-mono text-xs tabular-nums"
          defaultValue={article.sortOrder}
          name="sortOrder"
          placeholder="排序值"
          type="number"
        />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-foreground">发布状态</span>
        <StatusSelect defaultValue={article.status} />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-foreground">
          Markdown 正文
        </span>
        <Textarea
          className="min-h-72 bg-card font-mono text-xs leading-5"
          defaultValue={article.content}
          name="content"
          placeholder="Markdown 内容"
        />
      </label>
    </>
  );
}

function FaqEditFields({
  categories,
  faq,
}: {
  categories: KnowledgeCategory[];
  faq: FaqItem;
}) {
  return (
    <>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-foreground">问题</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={faq.question}
          name="question"
          placeholder="问题"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">所属分类</span>
        <CategorySelect
          categories={categories}
          defaultValue={faq.categoryId ?? "__none"}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">发布状态</span>
        <StatusSelect defaultValue={faq.status} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">相似问法</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={faq.aliases.join(", ")}
          name="aliases"
          placeholder="相似问法，用逗号分隔"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-foreground">标签</span>
        <Input
          className="h-8 bg-card text-xs"
          defaultValue={faq.tags.join(", ")}
          name="tags"
          placeholder="标签，用逗号分隔"
        />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-foreground">排序值</span>
        <Input
          className="h-8 bg-card font-mono text-xs tabular-nums"
          defaultValue={faq.sortOrder}
          name="sortOrder"
          placeholder="排序值"
          type="number"
        />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-foreground">标准答案</span>
        <Textarea
          className="min-h-56 bg-card text-xs leading-5"
          defaultValue={faq.answer}
          name="answer"
          placeholder="标准答案"
        />
      </label>
    </>
  );
}
