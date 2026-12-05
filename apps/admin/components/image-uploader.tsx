"use client";

import { Button } from "@wuliuqi/ui/components/button";
import { ImageLightbox } from "@wuliuqi/ui/components/image-lightbox";
import { Input } from "@wuliuqi/ui/components/input";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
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
    if (disabled || !files?.length) {
      return;
    }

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

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {images.map((image, index) => (
          <div
            className="group relative aspect-square overflow-hidden rounded-md border border-border bg-surface-subtle"
            key={`${image}-${index}`}
          >
            <button
              aria-label={`预览第 ${index + 1} 张图片`}
              className="relative size-full"
              title={`预览第 ${index + 1} 张图片`}
              type="button"
              onClick={() => {
                setPreviewIndex(index);
                setPreviewOpen(true);
              }}
            >
              <Image
                fill
                alt="上传图片"
                className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                sizes="160px"
                src={image}
                unoptimized
              />
            </button>
            <span className="pointer-events-none absolute bottom-1 left-1 rounded-sm bg-black/65 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white">
              {index + 1}
            </span>
            {!disabled ? (
              <Button
                aria-label="删除图片"
                className="absolute right-1 top-1 size-7 border border-border/80 bg-card/90 text-muted-foreground hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
                disabled={disabled}
                size="icon-sm"
                title="删除图片"
                type="button"
                variant="ghost"
                onClick={(event) => {
                  event.stopPropagation();
                  onChange(
                    images.filter((_, itemIndex) => itemIndex !== index),
                  );
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ))}
        {!disabled && images.length < maxCount ? (
          <button
            aria-label="添加图片"
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border-strong bg-surface-subtle/40 text-xs font-medium text-muted-foreground transition-colors hover:border-brand-border hover:bg-surface-hover/50 hover:text-foreground"
            disabled={uploading || disabled}
            title="添加图片"
            type="button"
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <Spinner className="size-4" />
            ) : (
              <ImagePlus className="size-5" />
            )}
            <span>{uploading ? "上传中..." : "添加图片"}</span>
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {images.length}/{maxCount}
            </span>
          </button>
        ) : null}
      </div>
      <Input
        ref={inputRef}
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        multiple
        type="file"
        onChange={(event) => handleFiles(event.target.files)}
      />
      <ImageLightbox
        downloadImage={(image) =>
          downloadImageWithWatermark(image, { text: "© 567手游店" })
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
