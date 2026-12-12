"use client";

import type { CarouselItem } from "@wuliuqi/types";
import { cn } from "@wuliuqi/ui/lib/utils";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { SHOP_CONFIG } from "@/lib/config";

const SWIPE_THRESHOLD = 48;
const AUTO_PLAY_INTERVAL_MS = 5000;
const AUTO_PLAY_PAUSE_AFTER_INTERACTION_MS = 6000;

export function HomeCarousel({ items }: { items: CarouselItem[] }) {
  const [active, setActive] = useState(0);
  const [focusPaused, setFocusPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const autoPlayPausedUntilRef = useRef(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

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

  if (items.length === 0) {
    return <HomeEditorialHero />;
  }

  const current = items[active] ?? items[0];

  if (!current) {
    return <HomeEditorialHero />;
  }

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

  return (
    <section
      aria-label="首页轮播图"
      className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-muted sm:aspect-[21/9] lg:aspect-[11/4]"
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
        alt={`${SHOP_CONFIG.siteName}活动轮播图`}
        className="select-none object-cover"
        draggable={false}
        fill
        priority
        sizes="(min-width: 1536px) 1456px, 100vw"
        src={current.url}
        unoptimized
      />

      {items.length > 1 ? (
        <>
          <button
            aria-label="上一张轮播图"
            className="absolute left-3 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur-sm transition-colors hover:bg-background sm:flex"
            type="button"
            onClick={showPrevious}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            aria-label="下一张轮播图"
            className="absolute right-3 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur-sm transition-colors hover:bg-background sm:flex"
            type="button"
            onClick={showNext}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <ChevronRight className="size-5" />
          </button>

          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 max-w-[95%] items-center rounded-full bg-black/35 px-1 backdrop-blur-sm">
            {items.map((item, index) => (
              <button
                key={`${item.url}-${item.sortOrder}`}
                aria-label={`切换到第 ${index + 1} 张轮播图`}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "flex h-9 w-7 min-w-0 items-center justify-center rounded-md after:h-1.5 after:rounded-full motion-safe:after:transition-all after:duration-200",
                  index === active
                    ? "after:w-5 after:bg-white"
                    : "after:w-1.5 after:bg-white/50",
                )}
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
        </>
      ) : null}
    </section>
  );
}

function HomeEditorialHero() {
  return (
    <section className="flex flex-col items-center justify-center rounded-xl bg-muted/60 px-6 py-14 text-center sm:py-20">
      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {SHOP_CONFIG.siteName} · 闲鱼担保交易
      </p>
      <h1 className="mt-3 max-w-2xl text-3xl font-medium tracking-tight text-foreground sm:text-5xl">
        严选实拍手游账号
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
        精选 CODM
        国际服与三国杀高价值账号，全部多图实拍、购前可核验，支持闲鱼平台担保与一对一答疑。
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          href="/collections/all"
        >
          浏览全部账号
          <ArrowRight className="size-4" />
        </Link>
        <Link
          className="inline-flex h-11 items-center rounded-lg border border-border bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          href="/recharge"
        >
          CODM 充值计算
        </Link>
      </div>
    </section>
  );
}
