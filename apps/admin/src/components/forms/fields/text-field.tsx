"use client";

import {
  FormFieldLabel,
  type HelpFieldProps,
} from "@/components/forms/form-field-label";

import * as React from "react";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useFieldContext, useFieldFeedback } from "@/lib/form-context";

/**
 * Text-style input (text, email, password, tel, url, time, number).
 * For `type='number'` the value converts at the edge: clearing writes
 * `undefined` so a required `z.number({ error: '…' })` reports a human
 * message instead of a type error.
 */
export function TextField({
  label,
  description,
  help,
  required,
  ...inputProps
}: HelpFieldProps &
  Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "onBlur">) {
  const field = useFieldContext<string | number | undefined>();
  const { isInvalid, errors } = useFieldFeedback();
  const isValidating = field.state.meta.isValidating;

  return (
    <Field data-invalid={isInvalid}>
      <FormFieldLabel
        htmlFor={field.name}
        label={label}
        required={required}
        help={help}
      />
      <div className="relative">
        <Input
          id={field.name}
          name={field.name}
          value={field.state.value ?? ""}
          onBlur={field.handleBlur}
          onChange={(e) =>
            field.handleChange(
              inputProps.type === "number"
                ? e.target.value === ""
                  ? undefined
                  : Number(e.target.value)
                : e.target.value,
            )
          }
          aria-required={required || undefined}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? `${field.name}-error` : undefined}
          {...inputProps}
        />
        {isValidating && (
          <Spinner className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2" />
        )}
      </div>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}
