"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { KeyboardEvent, MouseEvent, TouchEvent, WheelEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";

export type ImageLightboxDownloadHandler = (
  image: string,
  index: number,
) => Promise<void> | void;

export interface ImageLightboxLabels {
  close?: string;
  previous?: string;
  next?: string;
  saveCurrent?: string;
  saveAll?: string;
  imageAlt?: string;
}

export function ImageLightbox({
  downloadImage,
  images,
  labels = {},
  onClose,
  open,
  startIndex,
}: {
  downloadImage?: ImageLightboxDownloadHandler;
  images: string[];
  labels?: ImageLightboxLabels;
  onClose: () => void;
  open: boolean;
  startIndex: number;
}) {
  const [index, setIndex] = useState(startIndex);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchEndRef = useRef<{ x: number; y: number } | null>(null);
  const ignoreNextClickRef = useRef(false);

  const closeLabel = labels.close ?? "关闭图片预览";
  const previousLabel = labels.previous ?? "上一张";
  const nextLabel = labels.next ?? "下一张";
  const saveCurrentLabel = labels.saveCurrent ?? "保存当前";
  const saveAllLabel = labels.saveAll ?? "保存全部";
  const imageAlt = labels.imageAlt ?? "图片预览";

  const goPrevious = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  const goNext = useCallback(() => {
    setIndex((current) => Math.min(images.length - 1, current + 1));
  }, [images.length]);

  useEffect(() => {
    if (open) {
      setIndex(
        Math.min(Math.max(startIndex, 0), Math.max(images.length - 1, 0)),
      );
    }
  }, [images.length, open, startIndex]);

  if (!open || images.length === 0) {
    return null;
  }

  const currentImage = images[index];

  async function saveCurrent() {
    if (currentImage) {
      await downloadImage?.(currentImage, index);
    }
  }

  async function saveAll() {
    if (!downloadImage) return;
    for (const [imageIndex, image] of images.entries()) {
      await downloadImage(image, imageIndex);
    }
  }

  function stopClickPropagation(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  function runClickAction(event: MouseEvent, action: () => void) {
    event.preventDefault();
    event.stopPropagation();
    action();
  }

  function stopWheelPropagation(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (ignoreNextClickRef.current) {
      ignoreNextClickRef.current = false;
      return;
    }
    onClose();
  }

  function isInteractiveTouchTarget(target: EventTarget | null) {
    return (
      target instanceof Element &&
      Boolean(
        target.closest(
          "button,a,input,select,textarea,[role='button'],[role='link']",
        ),
      )
    );
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (isInteractiveTouchTarget(event.target)) {
      touchStartRef.current = null;
      touchEndRef.current = null;
      return;
    }
    event.stopPropagation();
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    touchEndRef.current = null;
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (isInteractiveTouchTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const touch = event.touches[0];
    if (!touch) return;
    touchEndRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (isInteractiveTouchTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const start = touchStartRef.current;
    const end = touchEndRef.current;
    touchStartRef.current = null;
    touchEndRef.current = null;
    if (!start) return;
    if (!end) {
      onClose();
      return;
    }
    const deltaX = end.x - start.x;
    const deltaY = end.y - start.y;
    const isHorizontalSwipe =
      Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25;
    if (!isHorizontalSwipe) return;
    ignoreNextClickRef.current = true;
    if (deltaX > 0) goPrevious();
    else goNext();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      event.stopPropagation();
      goPrevious();
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      goNext();
    }
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[70] bg-black/90" />
        <DialogPrimitive.Popup
          data-image-lightbox="true"
          className="fixed inset-0 z-[71] flex touch-none items-center justify-center bg-black/90 select-none outline-none"
          onClick={handleBackdropClick}
          onKeyDown={handleKeyDown}
          onWheel={stopWheelPropagation}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchMove}
          onTouchStart={handleTouchStart}
        >
          <DialogPrimitive.Title className="sr-only">
            {imageAlt}
          </DialogPrimitive.Title>

          <div
            className="absolute inset-x-3 top-3 z-10 flex items-center justify-between text-white"
            onClick={stopClickPropagation}
          >
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm tabular-nums">
              {index + 1} / {images.length}
            </span>
            <Button
              aria-label={closeLabel}
              className="rounded-full bg-white/15 text-white hover:bg-white/25"
              size="icon"
              type="button"
              variant="ghost"
              onClick={(event) => runClickAction(event, onClose)}
            >
              <Icons.close className="size-5" />
            </Button>
          </div>

          {currentImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="pointer-events-none h-full w-full object-contain"
              src={currentImage}
              alt={imageAlt}
              draggable={false}
            />
          ) : null}

          {index > 0 ? (
            <Button
              aria-label={previousLabel}
              className="absolute top-1/2 left-3 z-10 -translate-y-1/2 rounded-full bg-white/15 text-white hover:bg-white/25"
              size="icon"
              type="button"
              variant="ghost"
              onClick={(event) => runClickAction(event, goPrevious)}
            >
              <Icons.chevronLeft className="size-6" />
            </Button>
          ) : null}

          {index < images.length - 1 ? (
            <Button
              aria-label={nextLabel}
              className="absolute top-1/2 right-3 z-10 -translate-y-1/2 rounded-full bg-white/15 text-white hover:bg-white/25"
              size="icon"
              type="button"
              variant="ghost"
              onClick={(event) => runClickAction(event, goNext)}
            >
              <Icons.chevronRight className="size-6" />
            </Button>
          ) : null}

          {downloadImage ? (
            <div
              className="absolute right-3 bottom-5 z-10 flex gap-2"
              onClick={stopClickPropagation}
            >
              <Button
                className="rounded-full bg-white/15 text-white hover:bg-white/25"
                type="button"
                variant="ghost"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void saveCurrent();
                }}
              >
                <Icons.download className="size-4" />
                {saveCurrentLabel}
              </Button>
              <Button
                className="rounded-full bg-white/15 text-white hover:bg-white/25"
                type="button"
                variant="ghost"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void saveAll();
                }}
              >
                <Icons.download className="size-4" />
                {saveAllLabel}
              </Button>
            </div>
          ) : null}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
