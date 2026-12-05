"use client";

import type { CarouselItem } from "@wuliuqi/types";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { ScrapsButton } from "@/components/scraps-primitives";
import { fetchCarousel } from "@/lib/client-api";

const CAROUSEL_NAME = "home_ads";
const SWIPE_THRESHOLD = 48;
const AUTO_PLAY_INTERVAL_MS = 5000;
const AUTO_PLAY_PAUSE_AFTER_INTERACTION_MS = 5000;

export function HomeCarousel({
  className,
  onEmptyChange,
}: {
  className?: string;
  onEmptyChange?: (isEmpty: boolean) => void;
}) {
  const [items, setItems] = useState<CarouselItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const [focusPaused, setFocusPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const autoPlayPausedUntilRef = useRef(0);
  const requestIdRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);

  const loadCarousel = useCallback(
    async (retry = false) => {
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();

      requestControllerRef.current?.abort();
      requestControllerRef.current = controller;
      setLoading(true);

      if (!retry) {
        setError("");
      }

      try {
        const carousel = await fetchCarousel(CAROUSEL_NAME, {
          signal: controller.signal,
        });

        if (requestId !== requestIdRef.current) {
          return;
        }

        setItems(carousel.items);
        setError("");
        onEmptyChange?.(carousel.items.length === 0);
      } catch (loadError) {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current ||
          isAbortError(loadError)
        ) {
          return;
        }

        const message =
          loadError instanceof Error ? loadError.message : "轮播图加载失败";
        setItems([]);
        setError(message);
        onEmptyChange?.(false);
        toast.error(message);
      } finally {
        if (requestId === requestIdRef.current) {
          requestControllerRef.current = null;
          setLoading(false);
        }
      }
    },
    [onEmptyChange],
  );

  useEffect(() => {
    void loadCarousel();

    return () => {
      requestIdRef.current += 1;
      requestControllerRef.current?.abort();
    };
  }, [loadCarousel]);

  useEffect(() => {
    if (
      items.length < 2 ||
      focusPaused ||
      hoverPaused ||
      prefersReducedMotion
    ) {
      return;
    }

    let timer: number | undefined;
    let disposed = false;

    const scheduleNext = (delay: number) => {
      timer = window.setTimeout(tick, delay);
    };

    const tick = () => {
      if (disposed) {
        return;
      }

      const pauseRemaining = autoPlayPausedUntilRef.current - Date.now();

      if (pauseRemaining > 0) {
        scheduleNext(pauseRemaining);
        return;
      }

      setActive((current) => (current + 1) % items.length);
      scheduleNext(AUTO_PLAY_INTERVAL_MS);
    };

    scheduleNext(AUTO_PLAY_INTERVAL_MS);

    return () => {
      disposed = true;

      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [focusPaused, hoverPaused, items.length, prefersReducedMotion]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);

    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    setActive((current) => (items[current] ? current : 0));
  }, [items]);

  const pauseAutoPlay = useCallback(() => {
    autoPlayPausedUntilRef.current =
      Date.now() + AUTO_PLAY_PAUSE_AFTER_INTERACTION_MS;
  }, []);

  const showPrevious = useCallback(() => {
    pauseAutoPlay();
    setActive((current) => (current - 1 + items.length) % items.length);
  }, [items.length, pauseAutoPlay]);

  const showNext = useCallback(() => {
    pauseAutoPlay();
    setActive((current) => (current + 1) % items.length);
  }, [items.length, pauseAutoPlay]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (items.length < 2) {
      return;
    }

    pauseAutoPlay();
    dragStartXRef.current = event.clientX;
    dragPointerIdRef.current = event.pointerId;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (items.length < 2 || dragStartXRef.current === null) {
      return;
    }

    const deltaX = event.clientX - dragStartXRef.current;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStartXRef.current = null;
    dragPointerIdRef.current = null;

    if (Math.abs(deltaX) < SWIPE_THRESHOLD) {
      return;
    }

    if (deltaX > 0) {
      showPrevious();
    } else {
      showNext();
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLDivElement>) {
    if (
      dragPointerIdRef.current !== null &&
      event.currentTarget.hasPointerCapture(dragPointerIdRef.current)
    ) {
      event.currentTarget.releasePointerCapture(dragPointerIdRef.current);
    }

    dragStartXRef.current = null;
    dragPointerIdRef.current = null;
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocusPaused(false);
    }
  }

  const shellClass = cn(
    "scraps-panel relative aspect-[16/7] w-full overflow-hidden rounded-md sm:aspect-[11/5] lg:aspect-auto lg:h-full lg:min-h-[212px]",
    className,
  );

  if (loading && !error) {
    return (
      <section aria-label="首页轮播图占位" className={shellClass}>
        <Skeleton className="size-full rounded-none" />
      </section>
    );
  }

  if (error) {
    return (
      <section
        aria-label="首页轮播图加载失败"
        className={cn(
          shellClass,
          "flex items-center justify-center border-danger-border bg-danger-muted p-4 text-center",
        )}
      >
        <div className="flex flex-col items-center gap-2.5">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-danger-content">
              轮播图加载失败
            </div>
            <div className="text-xs text-muted-foreground">{error}</div>
          </div>
          <ScrapsButton
            disabled={loading}
            size="sm"
            title="重新加载轮播图"
            variant="secondary"
            onClick={() => void loadCarousel(true)}
          >
            {loading ? <Spinner /> : <RefreshCw size={14} />}
            {loading ? "重试中..." : "重新加载"}
          </ScrapsButton>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return null;
  }

  const current = items[active] ?? items[0];

  if (!current) {
    return null;
  }

  return (
    <section
      aria-label="首页轮播图"
      className={shellClass}
      style={{ touchAction: "pan-y" }}
      onBlurCapture={handleBlur}
      onFocusCapture={() => setFocusPaused(true)}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onPointerCancel={handlePointerCancel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <Image
        fill
        priority
        className="select-none object-cover"
        draggable={false}
        sizes="(min-width: 1024px) 780px, 100vw"
        src={current.url}
        alt="首页轮播图"
        unoptimized
      />
      {items.length > 1 ? (
        <>
          <button
            aria-label="上一张轮播图"
            className="absolute left-2 top-1/2 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border border-white/15 bg-[#181225]/70 text-white/90 backdrop-blur-sm transition-colors hover:bg-[#181225]/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid"
            title="上一张"
            type="button"
            onClick={showPrevious}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronLeft aria-hidden="true" size={18} strokeWidth={2} />
          </button>
          <button
            aria-label="下一张轮播图"
            className="absolute right-2 top-1/2 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border border-white/15 bg-[#181225]/70 text-white/90 backdrop-blur-sm transition-colors hover:bg-[#181225]/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid"
            title="下一张"
            type="button"
            onClick={showNext}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronRight aria-hidden="true" size={18} strokeWidth={2} />
          </button>

          {/* Bottom-right index & indicator bar */}
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-[5px] border border-white/15 bg-[#181225]/75 px-2 py-1 backdrop-blur-sm">
            <span className="font-mono text-[10px] font-medium text-white/90 tabular-nums">
              {active + 1}/{items.length}
            </span>
            <div className="flex items-center gap-1">
              {items.map((item, index) => (
                <button
                  key={`${item.url}-${item.sortOrder}`}
                  aria-label={`切换到第 ${index + 1} 张轮播图`}
                  className={cn(
                    "h-1.5 cursor-pointer rounded-full transition-all outline-none focus-visible:ring-1 focus-visible:ring-white",
                    index === active
                      ? "w-4 bg-primary"
                      : "w-1.5 bg-white/45 hover:bg-white/80",
                  )}
                  title={`切换到第 ${index + 1} 张轮播图`}
                  type="button"
                  onClick={() => {
                    pauseAutoPlay();
                    setActive(index);
                  }}
                  onPointerDown={(event) => {
                    pauseAutoPlay();
                    event.stopPropagation();
                  }}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
