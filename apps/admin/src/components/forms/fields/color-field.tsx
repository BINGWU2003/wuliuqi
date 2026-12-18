"use client";

import {
  Field,
  FieldError,
  FieldDescription,
  RequiredMark,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  useFieldFeedback,
  useFieldContext,
  type BaseFieldProps,
} from "@/lib/form-context";

/** Native color picker with a hex text input beside it. */
export function ColorField({ label, description, required }: BaseFieldProps) {
  const field = useFieldContext<string>();

  const { isInvalid, errors } = useFieldFeedback();
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <div className="flex items-center gap-3">
        <input
          aria-required={required || undefined}
          onBlur={field.handleBlur}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? field.name + "-error" : undefined}
          id={field.name}
          aria-label={label}
          type="color"
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border p-1 aria-invalid:border-destructive aria-invalid:focus:ring-destructive/20"
        />
        <Input
          aria-required={required || undefined}
          onBlur={field.handleBlur}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? field.name + "-error" : undefined}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          className="w-28 font-mono"
          placeholder="#000000"
          aria-label={`${label} hex value`}
        />
      </div>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={field.name + "-error"} errors={errors} />}
    </Field>
  );
}
