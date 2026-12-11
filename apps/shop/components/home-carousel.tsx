"use client";

import type { CarouselItem } from "@wuliuqi/types";
import { cn } from "@wuliuqi/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { fetchCarousel } from "@/lib/client-api";

const CAROUSEL_NAME = "home_ads";
const SWIPE_THRESHOLD = 48;
const AUTO_PLAY_INTERVAL_MS = 5000;
const AUTO_PLAY_PAUSE_AFTER_INTERACTION_MS = 5000;
const CAROUSEL_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedCarousel: { items: CarouselItem[]; savedAt: number } | null = null;

function readCachedCarousel(): CarouselItem[] | null {
  if (typeof window === "undefined" || !cachedCarousel) {
    return null;
  }

  if (Date.now() - cachedCarousel.savedAt > CAROUSEL_CACHE_TTL_MS) {
    cachedCarousel = null;
    return null;
  }

  return cachedCarousel.items;
}

export function HomeCarousel() {
  const [initialItems] = useState(() => readCachedCarousel());
  const [items, setItems] = useState<CarouselItem[]>(() => initialItems ?? []);
  const [loaded, setLoaded] = useState(() => initialItems !== null);
  const [active, setActive] = useState(0);
  const [focusPaused, setFocusPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const autoPlayPausedUntilRef = useRef(0);

  useEffect(() => {
    if (initialItems !== null) {
      return;
    }

    const controller = new AbortController();
    let mounted = true;

    fetchCarousel(CAROUSEL_NAME, { signal: controller.signal })
      .then((carousel) => {
        if (!mounted) {
          return;
        }
        cachedCarousel = { items: carousel.items, savedAt: Date.now() };
        setItems(carousel.items);
      })
      .catch(() => {
        // Silently hide promo strip on load error so homepage stays clean
        if (mounted) {
          setItems([]);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoaded(true);
        }
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [initialItems]);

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

  if (!loaded || items.length === 0) {
    return null;
  }

  const current = items[active] ?? items[0];

  if (!current) {
    return null;
  }

  return (
    <section
      aria-label="店铺活动公告横幅"
      className="group relative aspect-[2/1] w-full overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/20 sm:aspect-[11/5] lg:max-h-[460px]"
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
        className="select-none object-cover object-center"
        draggable={false}
        sizes="(min-width: 1280px) 1280px, 100vw"
        src={current.url}
        alt="店铺活动横幅"
        unoptimized
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/50 to-transparent" />
      {items.length > 1 ? (
        <>
          <button
            aria-label="上一张活动横幅"
            className="absolute left-3.5 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/50 text-white/90 backdrop-blur-md transition-all hover:border-primary/70 hover:bg-black/75 hover:text-primary focus-visible:opacity-100 sm:grid sm:opacity-75 sm:group-hover:opacity-100"
            type="button"
            onClick={showPrevious}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronLeft size={21} />
          </button>
          <button
            aria-label="下一张活动横幅"
            className="absolute right-3.5 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/50 text-white/90 backdrop-blur-md transition-all hover:border-primary/70 hover:bg-black/75 hover:text-primary focus-visible:opacity-100 sm:grid sm:opacity-75 sm:group-hover:opacity-100"
            type="button"
            onClick={showNext}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronRight size={21} />
          </button>
          <div className="absolute bottom-3.5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 backdrop-blur-md">
            {items.map((item, index) => (
              <button
                key={`${item.url}-${item.sortOrder}`}
                aria-label={`切换到第 ${index + 1} 张横幅`}
                className="flex h-3 cursor-pointer items-center"
                type="button"
                onClick={() => {
                  pauseAutoPlay();
                  setActive(index);
                }}
                onPointerDown={(event) => {
                  pauseAutoPlay();
                  event.stopPropagation();
                }}
              >
                <span
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    index === active ? "w-6 bg-primary" : "w-1.5 bg-white/55",
                  )}
                />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
