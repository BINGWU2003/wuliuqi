import { HelpTooltip } from "@/components/help-tooltip";
import { FieldLabel, RequiredMark } from "@/components/ui/field";
import type { BaseFieldProps } from "@/lib/form-context";

export type HelpFieldProps = BaseFieldProps & { help?: string };

export function FormFieldLabel({
  htmlFor,
  label,
  required,
  help,
  className,
}: HelpFieldProps & { htmlFor: string; className?: string }) {
  const fieldLabel = (
    <FieldLabel htmlFor={htmlFor} className={className}>
      {label}
      {required && <RequiredMark />}
    </FieldLabel>
  );

  if (!help) return fieldLabel;

  return (
    <div className="flex items-center gap-1">
      {fieldLabel}
      <HelpTooltip label={label}>{help}</HelpTooltip>
    </div>
  );
}
