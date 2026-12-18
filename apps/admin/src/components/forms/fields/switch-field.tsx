"use client";

import {
  FormFieldLabel,
  type HelpFieldProps,
} from "@/components/forms/form-field-label";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useFieldContext, useFieldFeedback } from "@/lib/form-context";

export function SwitchField({
  label,
  description,
  help,
  required,
  disabled,
}: HelpFieldProps & { disabled?: boolean }) {
  const field = useFieldContext<boolean>();
  const { isInvalid, errors } = useFieldFeedback();

  return (
    <Field orientation="horizontal" data-invalid={isInvalid}>
      <FieldContent>
        <FormFieldLabel
          htmlFor={field.name}
          label={label}
          required={required}
          help={help}
        />
        {description && <FieldDescription>{description}</FieldDescription>}
        {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
      </FieldContent>
      <Switch
        id={field.name}
        name={field.name}
        disabled={disabled}
        checked={field.state.value}
        onCheckedChange={field.handleChange}
        aria-required={required || undefined}
        onBlur={field.handleBlur}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? `${field.name}-error` : undefined}
      />
    </Field>
  );
}
