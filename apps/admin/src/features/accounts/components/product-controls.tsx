"use client";

import { useId, useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { zhCN } from "date-fns/locale";
import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldLabel, RequiredMark } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Option = { value: string; label: string };
type ChoiceProps = {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  onOpen?: () => void;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
};
export function Choice({
  label,
  options,
  value,
  onChange,
  onOpen,
  required,
  disabled,
  compact,
}: ChoiceProps) {
  const id = useId();
  const select = (
    <Select
      items={options}
      value={value}
      disabled={disabled}
      onOpenChange={(open) => {
        if (open) onOpen?.();
      }}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
    >
      <SelectTrigger
        id={id}
        className="w-full min-w-0"
        aria-label={label}
        aria-required={required}
      >
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  if (compact) return select;
  return (
    <Field className="min-w-0 gap-1.5">
      <FieldLabel htmlFor={id}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      {select}
    </Field>
  );
}
const timeOptions = (limit: number, unit: string) =>
  Array.from({ length: limit }, (_, n) => {
    const value = String(n).padStart(2, "0");
    return { value, label: value + unit };
  });
const hours = timeOptions(24, "时");
const minutes = timeOptions(60, "分");

// Keep the Beijing wall-clock value independent of the browser's time zone.
export function BeijingDateTime({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [date, time] = value.split("T");
  const [hour = "00", minute = "00"] = (time ?? "00:00").split(":");
  const selected = date ? parseISO(date) : undefined;
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>
        {label}（北京时间）{required && <RequiredMark />}
      </FieldLabel>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                id={id}
                type="button"
                variant="outline"
                className="justify-start font-normal"
                aria-required={required}
              />
            }
          >
            <Icons.calendar className="size-4" />
            {date || "选择日期"}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single"
              locale={zhCN}
              defaultMonth={selected}
              selected={selected}
              onSelect={(day) => {
                if (day) {
                  const now = new Date(Date.now() + 28800000)
                    .toISOString()
                    .slice(11, 16);
                  onChange(format(day, "yyyy-MM-dd") + "T" + (time || now));
                } else if (!required) onChange("");
                setOpen(false);
              }}
              autoFocus
            />
          </PopoverContent>
        </Popover>
        <Choice
          compact
          label={label + "小时"}
          disabled={!date}
          options={hours}
          value={hour}
          onChange={(v) => onChange(date + "T" + v + ":" + minute)}
        />
        <Choice
          compact
          label={label + "分钟"}
          disabled={!date}
          options={minutes}
          value={minute}
          onChange={(v) => onChange(date + "T" + hour + ":" + v)}
        />
      </div>
      {!required && value && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="w-fit px-0"
          onClick={() => onChange("")}
        >
          取消定时
        </Button>
      )}
    </Field>
  );
}
export function Disclosure({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="w-full justify-between"
          />
        }
      >
        {title}
        <Icons.chevronDown className="size-4" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 pt-3 text-sm">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
