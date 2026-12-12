"use client";

import { toast } from "@wuliuqi/ui/components/sonner";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import { Download, FolderDown, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "yet-another-react-lightbox/plugins/thumbnails.css";
import { SHOP_CONFIG } from "@/lib/config";

export function AccountLightbox({
  images,
  onClose,
  open,
  startIndex,
  title,
}: {
  images: string[];
  onClose: (index: number) => void;
  open: boolean;
  startIndex: number;
  title: string;
}) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [downloadingMode, setDownloadingMode] = useState<
    "current" | "all" | null
  >(null);

  useEffect(() => {
    if (open) {
      setCurrentIndex(
        Math.min(Math.max(startIndex, 0), Math.max(images.length - 1, 0)),
      );
    }
  }, [images.length, open, startIndex]);

  const slides = useMemo(
    () =>
      images.map((src, idx) => ({
        alt: `${title} 截图 ${idx + 1}`,
        src,
      })),
    [images, title],
  );

  const plugins = useMemo(
    () => (images.length > 1 ? [Zoom, Thumbnails, Counter] : [Zoom, Counter]),
    [images.length],
  );

  async function handleSaveCurrent() {
    const target = images[currentIndex];
    if (!target || downloadingMode !== null) {
      return;
    }

    setDownloadingMode("current");
    try {
      await downloadImageWithWatermark(target, {
        text: SHOP_CONFIG.watermarkText,
      });
      toast.success("当前截图已开始保存");
    } catch {
      toast.error("保存失败，可长按图片直接保存");
    } finally {
      setDownloadingMode(null);
    }
  }

  async function handleSaveAll() {
    if (images.length === 0 || downloadingMode !== null) {
      return;
    }

    setDownloadingMode("all");
    try {
      for (const image of images) {
        await downloadImageWithWatermark(image, {
          text: SHOP_CONFIG.watermarkText,
        });
      }
      toast.success(`已触发保存全部 ${images.length} 张截图`);
    } catch {
      toast.error("部分图片保存失败，请重试");
    } finally {
      setDownloadingMode(null);
    }
  }

  return (
    <Lightbox
      carousel={{ finite: images.length === 1, preload: 1 }}
      close={() => onClose(currentIndex)}
      controller={{ closeOnBackdropClick: true, closeOnPullDown: true }}
      counter={{
        container: {
          style: {
            fontFamily: "var(--font-mono)",
            fontSize: "13px",
            left: "16px",
            top: "12px",
          },
        },
      }}
      index={startIndex}
      labels={{
        Close: "关闭预览",
        Next: "下一张",
        Previous: "上一张",
        "Zoom in": "放大",
        "Zoom out": "缩小",
      }}
      on={{
        view: ({ index }) => setCurrentIndex(index),
      }}
      open={open}
      plugins={plugins}
      slides={slides}
      styles={{
        container: {
          backgroundColor: "rgba(10, 10, 10, 0.94)",
        },
        thumbnailsContainer: {
          backgroundColor: "rgba(10, 10, 10, 0.94)",
        },
      }}
      thumbnails={{
        border: 1,
        borderRadius: 6,
        gap: 8,
        height: 54,
        imageFit: "cover",
        padding: 4,
        position: "bottom",
        width: 72,
      }}
      toolbar={{
        buttons: [
          <button
            key="save-current"
            aria-label="保存当前截图"
            className="yarl__button inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-white/85 transition-colors hover:text-white disabled:opacity-50"
            disabled={downloadingMode !== null}
            title="保存当前截图（带水印）"
            type="button"
            onClick={() => void handleSaveCurrent()}
          >
            {downloadingMode === "current" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            <span className="hidden sm:inline">保存当前</span>
          </button>,
          ...(images.length > 1
            ? [
                <button
                  key="save-all"
                  aria-label="保存全部截图"
                  className="yarl__button inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-white/85 transition-colors hover:text-white disabled:opacity-50"
                  disabled={downloadingMode !== null}
                  title={`保存全部 ${images.length} 张截图（带水印）`}
                  type="button"
                  onClick={() => void handleSaveAll()}
                >
                  {downloadingMode === "all" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <FolderDown className="size-4" />
                  )}
                  <span className="hidden sm:inline">保存全部</span>
                </button>,
              ]
            : []),
          "close",
        ],
      }}
      zoom={{
        doubleClickDelay: 250,
        doubleTapDelay: 250,
        maxZoomPixelRatio: 4,
        scrollToZoom: true,
        zoomInMultiplier: 2,
      }}
    />
  );
}
