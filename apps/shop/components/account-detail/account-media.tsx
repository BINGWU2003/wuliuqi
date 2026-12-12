"use client";

import { cn } from "@wuliuqi/ui/lib/utils";
import { Expand } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { AccountLightbox } from "@/components/account-detail/account-lightbox";

const DESKTOP_VISIBLE_LIMIT = 8;

export function AccountMedia({
  className,
  images,
  title,
}: {
  className?: string;
  images: string[];
  title: string;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  function openLightbox(index: number) {
    setPreviewIndex(index);
    setPreviewOpen(true);
  }

  if (images.length === 0) {
    return (
      <div className={className}>
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">
          暂无实拍截图
        </div>
      </div>
    );
  }

  const visibleDesktopImages = images.slice(0, DESKTOP_VISIBLE_LIMIT);
  const hiddenCount = Math.max(0, images.length - DESKTOP_VISIBLE_LIMIT);

  return (
    <div className={className}>
      <div className="lg:hidden">
        <MobileMediaCarousel
          previewIndex={previewIndex}
          images={images}
          title={title}
          onPreview={openLightbox}
        />
      </div>

      <div
        className={cn(
          "hidden gap-2.5 lg:grid",
          visibleDesktopImages.length === 1 ? "grid-cols-1" : "grid-cols-2",
        )}
      >
        {visibleDesktopImages.map((image, index) => {
          const isOverflowTile =
            hiddenCount > 0 && index === visibleDesktopImages.length - 1;

          return (
            <button
              key={`${image}-${index}`}
              aria-label={
                isOverflowTile
                  ? `查看全部 ${images.length} 张账号截图`
                  : `查看大图：第 ${index + 1} 张账号截图`
              }
              className="group relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="button"
              onClick={() => openLightbox(index)}
            >
              <Image
                alt={`${title} 截图 ${index + 1}`}
                className="object-cover transition-transform duration-200 ease-out motion-safe:group-hover:scale-[1.03]"
                fill
                loading={index === 0 ? "eager" : "lazy"}
                priority={index === 0}
                sizes="(min-width: 1280px) 30vw, 45vw"
                src={image}
                unoptimized
              />
              {isOverflowTile ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-white backdrop-blur-[1px] transition-colors group-hover:bg-black/65">
                  <span className="font-mono text-2xl font-semibold">
                    +{hiddenCount}
                  </span>
                  <span className="text-xs font-medium">
                    查看全部 {images.length} 张截图
                  </span>
                </div>
              ) : (
                <span className="pointer-events-none absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-background/80 text-foreground opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
                  <Expand className="size-3.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <AccountLightbox
        images={images}
        open={previewOpen}
        startIndex={previewIndex}
        title={title}
        onClose={(index) => {
          setPreviewIndex(index);
          setPreviewOpen(false);
        }}
      />
    </div>
  );
}

function MobileMediaCarousel({
  previewIndex,
  images,
  onPreview,
  title,
}: {
  images: string[];
  previewIndex: number;
  onPreview: (index: number) => void;
  title: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!container) {
      return;
    }

    const sync = () => {
      const width = container.offsetWidth;
      if (width === 0) {
        return;
      }
      const next = Math.min(
        Math.max(0, Math.round(container.scrollLeft / width)),
        images.length - 1,
      );
      setSelectedIndex(next);
    };

    container.scrollTo({
      left: previewIndex * container.offsetWidth,
      behavior: "instant",
    });
    sync();
    container.addEventListener("scroll", sync, { passive: true });
    const resizeObserver = new ResizeObserver(sync);
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener("scroll", sync);
      resizeObserver.disconnect();
    };
  }, [container, images.length, previewIndex]);

  function scrollToImage(index: number) {
    if (!container) {
      return;
    }

    container.scrollTo({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      left: index * container.offsetWidth,
    });
    setSelectedIndex(index);
  }

  return (
    <div className="space-y-3">
      <div className="relative -mx-4 w-[calc(100%+2rem)] sm:-mx-5 sm:w-[calc(100%+2.5rem)]">
        <div
          ref={setContainer}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scrollbar-hide"
        >
          {images.map((image, index) => (
            <button
              key={`${image}-${index}`}
              aria-label={`点击查看大图：第 ${index + 1} 张`}
              className="relative aspect-[4/3] w-full shrink-0 snap-start snap-always overflow-hidden bg-muted"
              type="button"
              onClick={() => onPreview(index)}
            >
              <Image
                alt={`${title} 截图 ${index + 1}`}
                className="object-contain"
                draggable={false}
                fill
                loading={index === 0 ? "eager" : "lazy"}
                priority={index === 0}
                sizes="100vw"
                src={image}
                unoptimized
              />
            </button>
          ))}
        </div>

        <button
          aria-label="全屏查看截图"
          className="absolute bottom-3 right-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 font-mono text-xs text-white backdrop-blur-sm"
          type="button"
          onClick={() => onPreview(selectedIndex)}
        >
          <Expand className="size-3" />
          <span>
            {selectedIndex + 1} / {images.length}
          </span>
        </button>
      </div>

      {images.length > 1 && images.length <= 12 ? (
        <div className="flex justify-center">
          {images.map((_, index) => (
            <button
              key={index}
              aria-label={`切换到第 ${index + 1} 张截图`}
              aria-current={index === selectedIndex ? "true" : undefined}
              className={cn(
                "flex h-9 w-7 min-w-0 items-center justify-center rounded-md after:h-1.5 after:rounded-full motion-safe:after:transition-all after:duration-200",
                index === selectedIndex
                  ? "after:w-5 after:bg-foreground"
                  : "after:w-1.5 after:bg-muted-foreground/30",
              )}
              type="button"
              onClick={() => scrollToImage(index)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
