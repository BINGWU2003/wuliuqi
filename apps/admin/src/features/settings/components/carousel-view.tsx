"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CarouselItem } from "@wuliuqi/types";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useManualValidation } from "@/components/forms/validation";
import { RequiredMark } from "@/components/ui/field";
import { HelpTooltip } from "@/components/help-tooltip";
import { Icons } from "@/components/icons";
import { ImageLightbox } from "@/components/image-lightbox";
import PageContainer from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCarousel, updateCarousel, uploadImages } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";

const MAX_IMAGES = 6;

function reorder(items: CarouselItem[], fromIndex: number, toIndex: number) {
  const nextItems = [...items];
  const [moved] = nextItems.splice(fromIndex, 1);
  if (!moved) return items;
  nextItems.splice(toIndex, 0, moved);
  return nextItems.map((item, index) => ({ ...item, sortOrder: index }));
}

export function CarouselView({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragIndexRef = useRef<number | null>(null);

  const [items, setItems] = useState<CarouselItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  const carouselQuery = useQuery({
    queryKey: ["carousels", name],
    queryFn: () => fetchCarousel(name),
  });

  useEffect(() => {
    if (carouselQuery.data) {
      setItems(carouselQuery.data.items);
    }
  }, [carouselQuery.data]);

  const validation = useManualValidation(
    items.length ? {} : { items: "请至少添加一张轮播图" },
  );
  const saveMutation = useMutation({
    mutationFn: () => {
      const normalized = items.map((item, index) => ({
        ...item,
        sortOrder: index,
      }));
      return updateCarousel(name, normalized);
    },
    onSuccess: (saved) => {
      setItems(saved.items);
      void queryClient.invalidateQueries({ queryKey: ["carousels", name] });
      toast.success("轮播图已保存");
    },
    onError: (err) => validation.report(err),
  });

  async function handleFiles(files: FileList | null) {
    if (
      !files?.length ||
      uploading ||
      saveMutation.isPending ||
      items.length >= MAX_IMAGES
    )
      return;
    setUploading(true);
    try {
      const nextItems = [...items];
      const uploadFiles = Array.from(files).slice(0, MAX_IMAGES - items.length);
      const results = await uploadImages(uploadFiles, "banners/");
      for (const result of results) {
        nextItems.push({ sortOrder: nextItems.length, url: result.url });
      }
      validation.clear("items");
      setItems(nextItems);
      toast.success("图片已上传，请点击保存生效");
    } catch (uploadError) {
      toast.error(errorMessage(uploadError, "上传失败"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const isBusy = uploading || saveMutation.isPending;

  return (
    <PageContainer
      pageTitle="首页轮播"
      pageDescription={`配置标识：${name}，最多 ${MAX_IMAGES} 张。`}
      pageHeaderAction={
        <>
          <LoadingButton
            variant="outline"
            loading={uploading}
            loadingLabel="上传图片中…"
            disabled={isBusy || items.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
          >
            <Icons.photoPlus className="size-4" />
            添加图片
          </LoadingButton>
          <LoadingButton
            loading={saveMutation.isPending}
            loadingLabel="保存轮播图中…"
            disabled={isBusy || carouselQuery.isLoading}
            onClick={() => {
              if (validation.validate()) saveMutation.mutate();
            }}
          >
            保存轮播图
          </LoadingButton>
        </>
      }
    >
      <Input
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        multiple
        type="file"
        onChange={(event) => void handleFiles(event.target.files)}
      />

      <div ref={validation.root}>
        {validation.alert}
        <div
          role="group"
          aria-label="轮播图片"
          tabIndex={-1}
          {...validation.control("items", true)}
          className="rounded-xl aria-invalid:ring-1 aria-invalid:ring-destructive focus-visible:outline-destructive"
        >
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-1 text-base">
                轮播图片列表（{items.length} / {MAX_IMAGES}）<RequiredMark />
                <HelpTooltip label="轮播图片操作">
                  拖动卡片或点击箭头调整顺序。点击图片可放大预览，并下载带水印的图片。
                </HelpTooltip>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {validation.hint("items")}
              {carouselQuery.isLoading ? (
                <CarouselGridSkeleton />
              ) : items.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Icons.media />
                    </EmptyMedia>
                    <EmptyTitle>暂无轮播图</EmptyTitle>
                    <EmptyDescription>
                      上传图片后，点击保存即可更新商城首页轮播图。
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <LoadingButton
                      size="sm"
                      loading={uploading}
                      loadingLabel="上传图片中…"
                      disabled={isBusy}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Icons.photoPlus className="size-4" />
                      添加图片
                    </LoadingButton>
                  </EmptyContent>
                </Empty>
              ) : (
                <div
                  aria-busy={carouselQuery.isFetching || undefined}
                  className={cn(
                    "grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3",
                    carouselQuery.isFetching && "opacity-60 delay-150",
                  )}
                >
                  {items.map((item, index) => (
                    <div
                      key={`${item.url}-${index}`}
                      className="border-border bg-card overflow-hidden rounded-xl border transition-shadow hover:shadow-xs"
                      draggable={!isBusy}
                      onDragOver={(event) => {
                        if (!isBusy) event.preventDefault();
                      }}
                      onDragStart={() => {
                        if (!isBusy) dragIndexRef.current = index;
                      }}
                      onDrop={() => {
                        if (isBusy) return;
                        if (dragIndexRef.current !== null) {
                          setItems(reorder(items, dragIndexRef.current, index));
                        }
                        dragIndexRef.current = null;
                      }}
                    >
                      <div className="bg-muted relative aspect-[16/9] overflow-hidden">
                        <button
                          aria-label={`预览第 ${index + 1} 张轮播图`}
                          className="relative size-full"
                          type="button"
                          onClick={() => {
                            setPreviewIndex(index);
                            setPreviewOpen(true);
                          }}
                        >
                          <Image
                            fill
                            alt={`轮播图 ${index + 1}`}
                            className="object-cover"
                            sizes="360px"
                            src={item.url}
                            unoptimized
                          />
                        </button>
                      </div>
                      <div className="space-y-2.5 p-3">
                        <Input
                          disabled={isBusy}
                          placeholder="跳转链接（选填）"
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
                        <div className="flex items-center justify-between">
                          <div className="flex gap-1">
                            <Button
                              aria-label="上移"
                              disabled={isBusy || index === 0}
                              size="icon-sm"
                              variant="ghost"
                              onClick={() =>
                                setItems(reorder(items, index, index - 1))
                              }
                            >
                              <Icons.arrowUp className="size-4" />
                            </Button>
                            <Button
                              aria-label="下移"
                              disabled={isBusy || index === items.length - 1}
                              size="icon-sm"
                              variant="ghost"
                              onClick={() =>
                                setItems(reorder(items, index, index + 1))
                              }
                            >
                              <Icons.arrowDown className="size-4" />
                            </Button>
                          </div>
                          <Button
                            aria-label="删除轮播图"
                            disabled={isBusy}
                            size="icon-sm"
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
                            <Icons.trash className="text-destructive size-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ImageLightbox
        downloadImage={(image) =>
          downloadImageWithWatermark(image, { text: "© 五六七手游店" })
        }
        images={items.map((item) => item.url)}
        labels={{ imageAlt: "轮播图预览" }}
        open={previewOpen}
        startIndex={previewIndex}
        onClose={() => setPreviewOpen(false)}
      />
    </PageContainer>
  );
}

export function CarouselGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="轮播图加载中"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="border-border bg-card overflow-hidden rounded-xl border"
        >
          <Skeleton className="aspect-[16/9] w-full rounded-none" />
          <div className="space-y-2.5 p-3">
            <Skeleton className="h-9 w-full rounded-md" />
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-16 rounded-full" />
              <div className="flex gap-1">
                <Skeleton className="size-7 rounded-md" />
                <Skeleton className="size-7 rounded-md" />
                <Skeleton className="size-7 rounded-md" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
