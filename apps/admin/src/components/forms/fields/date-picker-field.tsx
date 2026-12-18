"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Field,
  FieldDescription,
  FieldError,
  RequiredMark,
  FieldLabel,
} from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Icons } from "@/components/icons";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import {
  useFieldContext,
  useFieldFeedback,
  type BaseFieldProps,
} from "@/lib/form-context";

/** Single date — Popover + Calendar per the shadcn date-picker pattern. */
export function DatePickerField({
  label,
  description,
  required,
  placeholder = "选择日期",
  disabledDates,
}: BaseFieldProps & {
  placeholder?: string;
  disabledDates?: (date: Date) => boolean;
}) {
  const field = useFieldContext<Date | undefined>();
  const { isInvalid, errors } = useFieldFeedback();

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              id={field.name}
              variant="outline"
              aria-required={required || undefined}
              onBlur={field.handleBlur}
              aria-invalid={isInvalid}
              aria-describedby={isInvalid ? `${field.name}-error` : undefined}
              className={cn(
                // Look like Input/SelectTrigger, not a filled outline button, on themes where the card colour differs from the page
                "border-input bg-transparent hover:bg-transparent aria-expanded:bg-transparent dark:border-input dark:bg-input/30 dark:hover:bg-input/50 dark:aria-expanded:bg-input/30",
                "w-full justify-start text-left font-normal",
                !field.state.value && "text-muted-foreground",
              )}
            />
          }
        >
          <Icons.calendar className="mr-2 h-4 w-4" />
          {field.state.value ? (
            format(field.state.value, "yyyy-MM-dd")
          ) : (
            <span>{placeholder}</span>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={zhCN}
            captionLayout="dropdown"
            selected={field.state.value}
            onSelect={(date) => field.handleChange(date)}
            disabled={disabledDates}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}

/** Date range — two-month Calendar in range mode. */
export function DateRangeField({
  label,
  description,
  required,
  placeholder = "选择日期范围",
}: BaseFieldProps & { placeholder?: string }) {
  const field = useFieldContext<DateRange | undefined>();
  const { isInvalid, errors } = useFieldFeedback();
  const range = field.state.value;

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              id={field.name}
              variant="outline"
              aria-required={required || undefined}
              onBlur={field.handleBlur}
              aria-invalid={isInvalid}
              aria-describedby={isInvalid ? `${field.name}-error` : undefined}
              className={cn(
                "border-input bg-transparent hover:bg-transparent aria-expanded:bg-transparent dark:border-input dark:bg-input/30 dark:hover:bg-input/50 dark:aria-expanded:bg-input/30",
                "w-full justify-start text-left font-normal",
                !range?.from && "text-muted-foreground",
              )}
            />
          }
        >
          <Icons.calendar className="mr-2 h-4 w-4" />
          {range?.from ? (
            range.to ? (
              <>
                {format(range.from, "yyyy-MM-dd")} 至{" "}
                {format(range.to, "yyyy-MM-dd")}
              </>
            ) : (
              format(range.from, "yyyy-MM-dd")
            )
          ) : (
            <span>{placeholder}</span>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            locale={zhCN}
            captionLayout="dropdown"
            selected={range}
            onSelect={field.handleChange}
            numberOfMonths={2}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}
