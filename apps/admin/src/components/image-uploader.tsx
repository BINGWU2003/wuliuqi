"use client";

import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import Image from "next/image";
import { useRef, useState, useEffectEvent, useEffect } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import { ImageLightbox } from "@/components/image-lightbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadImages } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

const UPLOAD_PARALLEL_LIMIT = 3;

export function ImageUploader({
  disabled = false,
  folder,
  images,
  maxCount = 10,
  onChange,
  onUploadingChange,
}: {
  disabled?: boolean;
  folder: string;
  images: string[];
  maxCount?: number;
  onChange: (images: string[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (disabled || uploading || !files?.length) {
      return;
    }

    if (images.length + files.length > maxCount)
      return void toast.error("图片最多 " + maxCount + " 张");
    setUploading(true);
    onUploadingChange?.(true);

    try {
      const nextImages = [...images];
      const uploadFiles = Array.from(files).slice(0, maxCount - images.length);
      const results = await uploadImages(
        uploadFiles,
        folder,
        UPLOAD_PARALLEL_LIMIT,
      );

      for (const result of results) {
        nextImages.push(result.url);
      }

      onChange(nextImages);
      toast.success("图片已上传");
    } catch (uploadError) {
      toast.error(errorMessage(uploadError, "上传失败"));
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  const paste = useEffectEvent((e: ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (
      !disabled &&
      files?.length &&
      Array.from(files).every((f) => f.type.startsWith("image/"))
    ) {
      e.preventDefault();
      void handleFiles(files);
    }
  });
  useEffect(() => {
    if (maxCount !== 30) return;
    const handler = (e: ClipboardEvent) => paste(e);
    document.addEventListener("paste", handler);
    return () => document.removeEventListener("paste", handler);
  }, [maxCount]);
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {images.map((image, index) => (
          <div
            draggable={!disabled && !uploading && maxCount === 30}
            onDragStart={(e) =>
              e.dataTransfer.setData(
                "application/x-product-image",
                String(index),
              )
            }
            onDrop={(e) => {
              const from = e.dataTransfer.getData(
                "application/x-product-image",
              );
              if (!from || disabled || uploading) return;
              e.preventDefault();
              e.stopPropagation();
              const next = images.slice(),
                [moving] = next.splice(Number(from), 1);
              if (moving) {
                next.splice(index, 0, moving);
                onChange(next);
              }
            }}
            key={`${image}-${index}`}
            className="border-border bg-muted group relative aspect-square overflow-hidden rounded-lg border"
          >
            <Button
              variant="ghost"
              aria-label={`预览第 ${index + 1} 张图片`}
              className="relative size-full p-0"
              title={`预览第 ${index + 1} 张图片`}
              type="button"
              onClick={() => {
                setPreviewIndex(index);
                setPreviewOpen(true);
              }}
            >
              <Image
                draggable={false}
                fill
                alt="上传图片"
                className="object-cover"
                sizes="160px"
                src={image}
                unoptimized
              />
            </Button>
            {maxCount === 30 && (
              <div className="bg-background/95 absolute inset-x-0 bottom-0 flex items-center justify-between px-1 text-xs">
                <span>{index === 0 ? "封面" : index + 1}</span>
                {!disabled && (
                  <div>
                    {[-1, 1].map((step) => (
                      <Button
                        variant="ghost"
                        key={step}
                        type="button"
                        size="icon-xs"
                        className="disabled:opacity-30"
                        aria-label={step < 0 ? "前移图片" : "后移图片"}
                        disabled={
                          uploading ||
                          index + step < 0 ||
                          index + step >= images.length
                        }
                        onClick={() => {
                          const next = images.slice();
                          next.splice(index, 1);
                          next.splice(index + step, 0, image);
                          onChange(next);
                        }}
                      >
                        {step < 0 ? "←" : "→"}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <Button
              aria-label="删除图片"
              className="bg-background/90 absolute top-1.5 right-1.5 size-7 sm:opacity-0 sm:group-hover:opacity-100"
              disabled={disabled || uploading}
              size="icon-sm"
              title="删除图片"
              type="button"
              variant="ghost"
              onClick={(event) => {
                event.stopPropagation();
                onChange(images.filter((_, itemIndex) => itemIndex !== index));
              }}
            >
              <Icons.trash className="size-3.5" />
            </Button>
          </div>
        ))}
        {!disabled && images.length < maxCount ? (
          <Button
            variant="ghost"
            aria-label="添加图片"
            className="border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground aspect-square h-auto w-full flex-col gap-2 border-dashed"
            disabled={uploading || disabled}
            title="添加图片"
            type="button"
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <Icons.spinner className="size-5 animate-spin" />
            ) : (
              <Icons.photoPlus className="size-5" />
            )}
            <span>{uploading ? "上传中..." : "添加图片"}</span>
          </Button>
        ) : null}
      </div>
      <Input
        ref={inputRef}
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        multiple
        type="file"
        onChange={(event) => void handleFiles(event.target.files)}
      />
      <ImageLightbox
        downloadImage={(image) =>
          downloadImageWithWatermark(image, { text: "© 五六七手游店" })
        }
        images={images}
        labels={{ imageAlt: "上传图片预览" }}
        open={previewOpen}
        startIndex={previewIndex}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
