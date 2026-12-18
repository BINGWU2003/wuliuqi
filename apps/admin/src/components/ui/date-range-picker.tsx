"use client";

import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import * as React from "react";
import type { DateRange } from "react-day-picker";
import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export interface DateRangePreset {
  value: string;
  label: string;
  range?: DateRange;
}

export interface DateRangePickerProps {
  value?: DateRange;
  onChange: (value: DateRange | undefined) => void;
  presets?: DateRangePreset[];
  selectedPreset?: string;
  onPresetChange?: (value: string) => void;
  onReset?: () => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function DateRangePicker({
  value,
  onChange,
  presets = [],
  selectedPreset,
  onPresetChange,
  onReset,
  placeholder = "选择日期范围",
  className,
  disabled,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  const isMobile = useIsMobile();

  const activePreset = presets.find(
    (p) => p.value === selectedPreset && p.value !== "all",
  );
  const hasValue = Boolean(value?.from || value?.to || activePreset);

  const displayLabel = React.useMemo(() => {
    if (activePreset) {
      return activePreset.label;
    }
    if (value?.from) {
      if (value.to) {
        return `${format(value.from, "yyyy-MM-dd")} 至 ${format(value.to, "yyyy-MM-dd")}`;
      }
      return `${format(value.from, "yyyy-MM-dd")} 至 …`;
    }
    return placeholder;
  }, [activePreset, placeholder, value]);

  function handleReset(event: React.MouseEvent) {
    event.stopPropagation();
    if (onReset) {
      onReset();
    } else {
      onChange(undefined);
      onPresetChange?.("all");
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "border-input dark:border-input dark:bg-input/30 dark:hover:bg-input/50 dark:aria-expanded:bg-input/30 justify-start bg-transparent font-normal hover:bg-transparent aria-expanded:bg-transparent",
              !hasValue && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        {hasValue ? (
          <span
            role="button"
            tabIndex={-1}
            aria-label="清空日期筛选"
            className="text-muted-foreground hover:text-foreground rounded-sm transition-colors"
            onClick={handleReset}
          >
            <Icons.circleX className="size-4" />
          </span>
        ) : (
          <Icons.calendar className="text-muted-foreground size-4" />
        )}
        <span className="truncate">{displayLabel}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <div className="flex flex-col sm:flex-row">
          {presets.length > 0 ? (
            <div className="border-border grid grid-cols-3 content-start gap-1 border-b p-2 sm:min-w-28 sm:grid-cols-1 sm:border-r sm:border-b-0">
              {presets.map((preset) => (
                <Button
                  key={preset.value}
                  type="button"
                  size="sm"
                  variant="ghost"
                  className={cn(
                    "justify-start px-2 text-xs font-normal",
                    preset.value === selectedPreset &&
                      "bg-accent text-accent-foreground font-medium",
                  )}
                  onClick={() => {
                    if (onPresetChange) {
                      onPresetChange(preset.value);
                    } else {
                      onChange(preset.range);
                    }
                    setOpen(false);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          ) : null}
          <div className="flex flex-col">
            <Calendar
              autoFocus
              captionLayout="dropdown"
              defaultMonth={value?.from}
              locale={zhCN}
              mode="range"
              numberOfMonths={isMobile ? 1 : 2}
              selected={value}
              onSelect={onChange}
            />
            {hasValue ? (
              <>
                <Separator />
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-muted-foreground text-xs">
                    {value?.from && value?.to
                      ? `${format(value.from, "yyyy-MM-dd")} 至 ${format(value.to, "yyyy-MM-dd")}`
                      : (activePreset?.label ?? "请选择结束日期")}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={(event) => {
                      handleReset(event);
                      setOpen(false);
                    }}
                  >
                    清空
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
