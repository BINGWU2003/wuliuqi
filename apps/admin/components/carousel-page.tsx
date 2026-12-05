"use client";

import type { CarouselItem } from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import { ImageLightbox } from "@wuliuqi/ui/components/image-lightbox";
import { Input } from "@wuliuqi/ui/components/input";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  ImagePlus,
  Images,
  Save,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioSectionPanel,
} from "@/components/studio-primitives";
import { fetchCarousel, updateCarousel, uploadImages } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

const MAX_IMAGES = 6;

function reorder(items: CarouselItem[], fromIndex: number, toIndex: number) {
  const nextItems = [...items];
  const [moved] = nextItems.splice(fromIndex, 1);

  if (!moved) {
    return items;
  }

  nextItems.splice(toIndex, 0, moved);
  return nextItems.map((item, index) => ({ ...item, sortOrder: index }));
}

export function CarouselPage({ name }: { name: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragIndexRef = useRef<number | null>(null);
  const [items, setItems] = useState<CarouselItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  async function loadCarousel() {
    setLoading(true);

    try {
      const carousel = await fetchCarousel(name);
      setItems(carousel.items);
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载失败"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCarousel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  async function handleFiles(files: FileList | null) {
    if (!files?.length || uploading || saving || items.length >= MAX_IMAGES) {
      return;
    }

    setUploading(true);

    try {
      const nextItems = [...items];
      const uploadFiles = Array.from(files).slice(0, MAX_IMAGES - items.length);
      const results = await uploadImages(uploadFiles, "banners/");

      for (const result of results) {
        nextItems.push({
          sortOrder: nextItems.length,
          url: result.url,
        });
      }

      setItems(nextItems);
      toast.success("图片已上传");
    } catch (uploadError) {
      toast.error(errorMessage(uploadError, "上传失败"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function save() {
    if (saving || uploading) {
      return;
    }

    setSaving(true);

    try {
      const normalizedItems = items.map((item, index) => ({
        ...item,
        sortOrder: index,
      }));
      await updateCarousel(name, normalizedItems);
      setItems(normalizedItems);
      toast.success("轮播图已保存");
    } catch (saveError) {
      toast.error(errorMessage(saveError, "保存失败"));
    } finally {
      setSaving(false);
    }
  }

  const isBusy = saving || uploading;

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <>
            <Button
              disabled={isBusy || items.length >= MAX_IMAGES}
              size="sm"
              title="添加图片"
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? (
                <Spinner className="size-3.5" />
              ) : (
                <ImagePlus className="size-3.5" />
              )}
              {uploading ? "上传中..." : "添加图片"}
            </Button>
            <Button
              disabled={isBusy || items.length === 0}
              size="sm"
              title="保存轮播图"
              type="button"
              variant="brand"
              onClick={save}
            >
              {saving ? (
                <Spinner className="size-3.5" />
              ) : (
                <Save className="size-3.5" />
              )}
              {saving ? "保存中..." : "保存配置"}
            </Button>
          </>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {name} · {items.length}/{MAX_IMAGES}
          </span>
        }
        description="拖拽卡片或使用上下移调整商城首页轮播展示顺序，点击图片可大图预览"
        title="首页轮播"
      />

      <Input
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        multiple
        type="file"
        onChange={(event) => handleFiles(event.target.files)}
      />

      <StudioSectionPanel
        description={`支持拖拽排序，最多配置 ${MAX_IMAGES} 张广告图片`}
        title="轮播列表"
      >
        {loading ? (
          <CarouselLoadingGrid />
        ) : items.length === 0 ? (
          <StudioEmptyState
            action={
              <Button
                disabled={isBusy}
                size="sm"
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="size-3.5" />
                上传首张轮播图
              </Button>
            }
            description="上传轮播图片并保存配置后将同步展示在商城首页"
            icon={Images}
            title="暂无轮播图"
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <div
                className="group overflow-hidden rounded-md border border-border bg-background transition-colors hover:border-border-strong"
                draggable={!isBusy}
                key={`${item.url}-${index}`}
                onDragOver={(event) => {
                  if (!isBusy) {
                    event.preventDefault();
                  }
                }}
                onDragStart={() => {
                  if (isBusy) {
                    return;
                  }
                  dragIndexRef.current = index;
                }}
                onDrop={() => {
                  if (isBusy) {
                    return;
                  }
                  if (dragIndexRef.current !== null) {
                    setItems(reorder(items, dragIndexRef.current, index));
                  }
                  dragIndexRef.current = null;
                }}
              >
                <div className="relative aspect-[16/9] overflow-hidden border-b border-border bg-surface-subtle">
                  <button
                    aria-label={`预览第 ${index + 1} 张轮播图`}
                    className="relative size-full"
                    title={`预览第 ${index + 1} 张轮播图`}
                    type="button"
                    onClick={() => {
                      setPreviewIndex(index);
                      setPreviewOpen(true);
                    }}
                  >
                    <Image
                      fill
                      alt={`轮播图 ${index + 1}`}
                      className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      sizes="360px"
                      src={item.url}
                      unoptimized
                    />
                  </button>
                  <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-sm bg-black/70 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-white">
                    <GripVertical className="size-3 opacity-80" />#{index + 1}
                  </span>
                </div>
                <div className="space-y-2.5 p-3">
                  <Input
                    className="h-8 bg-card font-mono text-xs"
                    disabled={isBusy}
                    placeholder="跳转链接，可选（https://...）"
                    value={item.linkUrl ?? ""}
                    onChange={(event) =>
                      setItems(
                        items.map((nextItem, itemIndex) =>
                          itemIndex === index
                            ? { ...nextItem, linkUrl: event.target.value }
                            : nextItem,
                        ),
                      )
                    }
                  />
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <Button
                        aria-label="上移"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        disabled={isBusy || index === 0}
                        size="icon-sm"
                        title="上移"
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setItems(reorder(items, index, index - 1))
                        }
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        aria-label="下移"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        disabled={isBusy || index === items.length - 1}
                        size="icon-sm"
                        title="下移"
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setItems(reorder(items, index, index + 1))
                        }
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                    </div>
                    <Button
                      aria-label="删除"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      disabled={isBusy}
                      size="icon-sm"
                      title="删除"
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        setItems(
                          items
                            .filter((_, itemIndex) => itemIndex !== index)
                            .map((nextItem, itemIndex) => ({
                              ...nextItem,
                              sortOrder: itemIndex,
                            })),
                        )
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </StudioSectionPanel>

      <ImageLightbox
        downloadImage={(image) =>
          downloadImageWithWatermark(image, { text: "© 567手游店" })
        }
        images={items.map((item) => item.url)}
        labels={{ imageAlt: "轮播图预览" }}
        open={previewOpen}
        startIndex={previewIndex}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}

function CarouselLoadingGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          className="overflow-hidden rounded-md border border-border bg-background"
          key={index}
        >
          <Skeleton className="aspect-[16/9] rounded-none" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-8 w-full" />
            <div className="flex justify-between gap-1">
              <div className="flex gap-1">
                <Skeleton className="size-7" />
                <Skeleton className="size-7" />
              </div>
              <Skeleton className="size-7" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
