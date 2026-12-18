"use client";

import * as React from "react";
import {
  FormFieldLabel,
  type HelpFieldProps,
} from "@/components/forms/form-field-label";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useFieldContext, useFieldFeedback } from "@/lib/form-context";

export function TextareaField({
  label,
  description,
  help,
  required,
  showCount,
  ...textareaProps
}: HelpFieldProps & {
  /** Show a character counter (uses `maxLength` as the denominator). */
  showCount?: boolean;
} & Omit<
    React.ComponentProps<typeof Textarea>,
    "value" | "onChange" | "onBlur"
  >) {
  const field = useFieldContext<string>();
  const { isInvalid, errors } = useFieldFeedback();

  return (
    <Field data-invalid={isInvalid}>
      <FormFieldLabel
        htmlFor={field.name}
        label={label}
        required={required}
        help={help}
      />
      <Textarea
        id={field.name}
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(e) => field.handleChange(e.target.value)}
        aria-required={required || undefined}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? `${field.name}-error` : undefined}
        {...textareaProps}
      />
      {showCount && textareaProps.maxLength && (
        <div className="text-muted-foreground text-right text-sm">
          {field.state.value?.length || 0} / {textareaProps.maxLength}
        </div>
      )}
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}
