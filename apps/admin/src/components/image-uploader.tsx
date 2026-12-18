"use client";

import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import Image from "next/image";
import { useRef, useState } from "react";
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
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {images.map((image, index) => (
          <div
            key={`${image}-${index}`}
            className="border-border bg-muted group relative aspect-square overflow-hidden rounded-lg border"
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
                className="object-cover"
                sizes="160px"
                src={image}
                unoptimized
              />
            </button>
            <Button
              aria-label="删除图片"
              className="bg-background/90 absolute top-1.5 right-1.5 size-7 sm:opacity-0 sm:group-hover:opacity-100"
              disabled={disabled}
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
          <button
            aria-label="添加图片"
            className="border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-medium transition-colors"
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
          </button>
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
