"use client";

import {
  FormFieldLabel,
  type HelpFieldProps,
} from "@/components/forms/form-field-label";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFieldContext, useFieldFeedback } from "@/lib/form-context";

export function SelectField({
  label,
  description,
  help,
  required,
  disabled,
  placeholder = "请选择",
  options,
}: HelpFieldProps & {
  disabled?: boolean;
  placeholder?: string;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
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
      {/* `items` lets the trigger show the label for a preset value before the popup has
          ever opened (Base UI only learns labels from mounted items otherwise) */}
      <Select
        disabled={disabled}
        items={options}
        name={field.name}
        value={field.state.value}
        onValueChange={(value) => field.handleChange(value ?? "")}
      >
        <SelectTrigger
          id={field.name}
          className="w-full"
          aria-required={required || undefined}
          onBlur={field.handleBlur}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? `${field.name}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((opt) => (
              <SelectItem
                key={opt.value}
                value={opt.value}
                disabled={opt.disabled}
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}
