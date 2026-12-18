"use client";

import {
  FormFieldLabel,
  type HelpFieldProps,
} from "@/components/forms/form-field-label";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { useFieldContext, useFieldFeedback } from "@/lib/form-context";

/** Single boolean checkbox (terms, consent, …). */
export function CheckboxField({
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
      <Checkbox
        id={field.name}
        name={field.name}
        disabled={disabled}
        checked={field.state.value}
        onCheckedChange={(checked) => field.handleChange(checked === true)}
        aria-required={required || undefined}
        onBlur={field.handleBlur}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? `${field.name}-error` : undefined}
      />
      <FieldContent>
        <FormFieldLabel
          htmlFor={field.name}
          className="font-normal"
          label={label}
          required={required}
          help={help}
        />
        {description && <FieldDescription>{description}</FieldDescription>}
        {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
      </FieldContent>
    </Field>
  );
}
