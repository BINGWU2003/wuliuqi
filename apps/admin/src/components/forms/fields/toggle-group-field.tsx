"use client";

import * as React from "react";
import {
  Field,
  FieldError,
  FieldDescription,
  RequiredMark,
  FieldLabel,
} from "@/components/ui/field";
import { ToggleGroup } from "@/components/ui/toggle-group";
import {
  useFieldFeedback,
  useFieldContext,
  type BaseFieldProps,
} from "@/lib/form-context";

/**
 * Multi-select toggle group over a `string[]` value. Pass `ToggleGroupItem`s
 * as children; use with `mode='array'` on the `<form.AppField>`.
 */
export function ToggleGroupField({
  label,
  description,
  required,
  children,
}: BaseFieldProps & { children: React.ReactNode }) {
  const field = useFieldContext<string[]>();
  const labelId = `${field.name}-label`;

  const { isInvalid, errors } = useFieldFeedback();
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel id={labelId}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <ToggleGroup
        aria-required={required || undefined}
        onBlur={field.handleBlur}
        aria-invalid={isInvalid}
        className="rounded-md aria-invalid:ring-1 aria-invalid:ring-destructive"
        aria-describedby={isInvalid ? field.name + "-error" : undefined}
        multiple
        variant="outline"
        aria-labelledby={labelId}
        value={field.state.value || []}
        onValueChange={(val) => field.handleChange(val)}
      >
        {children}
      </ToggleGroup>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={field.name + "-error"} errors={errors} />}
    </Field>
  );
}
