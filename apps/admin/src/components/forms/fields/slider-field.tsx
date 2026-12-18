"use client";

import {
  Field,
  FieldError,
  FieldDescription,
  RequiredMark,
  FieldLabel,
} from "@/components/ui/field";
import { Slider } from "@/components/ui/slider";
import {
  useFieldFeedback,
  useFieldContext,
  type BaseFieldProps,
} from "@/lib/form-context";

export function SliderField({
  label,
  description,
  required,
  min = 0,
  max = 100,
  step = 1,
}: BaseFieldProps & {
  min?: number;
  max?: number;
  step?: number;
}) {
  const field = useFieldContext<number>();
  const labelId = `${field.name}-label`;

  const { isInvalid, errors } = useFieldFeedback();
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel id={labelId}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <div className="px-1">
        <Slider
          aria-required={required || undefined}
          aria-invalid={isInvalid}
          className="rounded-md aria-invalid:ring-1 aria-invalid:ring-destructive"
          aria-describedby={isInvalid ? field.name + "-error" : undefined}
          min={min}
          max={max}
          step={step}
          value={[field.state.value]}
          onValueChange={(v) => field.handleChange(Array.isArray(v) ? v[0] : v)}
          onBlur={field.handleBlur}
          aria-labelledby={labelId}
        />
        <div className="text-muted-foreground mt-1 flex justify-between text-xs tabular-nums">
          <span>{min}</span>
          <span className="text-foreground font-medium">
            {field.state.value}
          </span>
          <span>{max}</span>
        </div>
      </div>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={field.name + "-error"} errors={errors} />}
    </Field>
  );
}
