"use client";

import { Button } from "@wuliuqi/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@wuliuqi/ui/components/dropdown-menu";
import {
  applyTheme,
  getThemePreference,
  resolveTheme,
  setThemePreference,
  subscribeSystemTheme,
  type ThemePreference,
} from "@wuliuqi/ui/lib/theme";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Check, Laptop, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export const ADMIN_THEME_STORAGE_KEY = "wuliuqi-admin-theme";
const THEME_SYNC_EVENT = "wuliuqi-admin-theme-preference-change";

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
  { value: "system", label: "跟随系统", icon: Laptop },
];

export function updateAdminThemePreference(preference: ThemePreference) {
  setThemePreference(ADMIN_THEME_STORAGE_KEY, preference);

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ThemePreference>(THEME_SYNC_EVENT, {
        detail: preference,
      }),
    );
  }
}

export function useAdminThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = getThemePreference(ADMIN_THEME_STORAGE_KEY);
    setPreference(initial);
    applyTheme(resolveTheme(initial));
    setMounted(true);

    const handleSync = (event: Event) => {
      const next = (event as CustomEvent<ThemePreference>).detail;
      if (next === "light" || next === "dark" || next === "system") {
        setPreference(next);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ADMIN_THEME_STORAGE_KEY) {
        return;
      }

      const next = getThemePreference(ADMIN_THEME_STORAGE_KEY);
      setPreference(next);
      applyTheme(resolveTheme(next));
    };

    window.addEventListener(THEME_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(THEME_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!mounted || preference !== "system") {
      return;
    }

    return subscribeSystemTheme((systemTheme) => {
      applyTheme(systemTheme);
    });
  }, [mounted, preference]);

  const selectPreference = useCallback((next: ThemePreference) => {
    setPreference(next);
    updateAdminThemePreference(next);
  }, []);

  return { mounted, preference, selectPreference };
}

export function StudioThemeSwitcher({
  mode = "dropdown",
  className,
}: {
  mode?: "dropdown" | "segmented";
  className?: string;
}) {
  const { mounted, preference, selectPreference } = useAdminThemePreference();

  if (mode === "segmented") {
    return (
      <div
        aria-label="切换主题模式"
        className={cn(
          "inline-grid grid-cols-3 rounded-md border border-border bg-surface-subtle p-0.5",
          className,
        )}
        role="radiogroup"
      >
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = mounted && preference === option.value;

          return (
            <button
              aria-checked={active}
              className={cn(
                "inline-flex h-7 items-center justify-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              key={option.value}
              role="radio"
              type="button"
              onClick={() => selectPreference(option.value)}
            >
              <Icon className="size-3.5" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const ActiveIcon = !mounted
    ? Laptop
    : preference === "dark"
      ? Moon
      : preference === "light"
        ? Sun
        : Laptop;

  const activeLabel = !mounted
    ? "切换主题"
    : preference === "dark"
      ? "深色模式"
      : preference === "light"
        ? "浅色模式"
        : "跟随系统";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`主题模式：${activeLabel}`}
          className={cn(
            "size-8 text-muted-foreground hover:text-foreground",
            className,
          )}
          size="icon-sm"
          title={`主题：${activeLabel}`}
          type="button"
          variant="ghost"
        >
          <ActiveIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = mounted && preference === option.value;

          return (
            <DropdownMenuItem
              className="flex items-center justify-between text-xs"
              key={option.value}
              onSelect={() => selectPreference(option.value)}
            >
              <span className="flex items-center gap-2">
                <Icon className="size-3.5 text-muted-foreground" />
                <span>{option.label}</span>
              </span>
              {selected ? (
                <Check className="size-3.5 text-brand-accent" />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
