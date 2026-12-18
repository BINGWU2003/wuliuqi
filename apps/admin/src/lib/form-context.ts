"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { createFormHookContexts } from "@tanstack/react-form";

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

export const ServerErrors = createContext<{
  errors: Record<string, string>;
  clear: (name: string) => void;
  submitted: boolean;
} | null>(null);
export function useFieldFeedback() {
  const field = useFieldContext();
  const feedback = useContext(ServerErrors);
  const previous = useRef(field.state.value);
  useEffect(() => {
    if (!Object.is(previous.current, field.state.value)) {
      previous.current = field.state.value;
      feedback?.clear(field.name);
      if (field.name === "postfix") feedback?.clear("prefix");
    }
  }, [field.name, field.state.value, feedback]);
  const meta = field.state.meta;
  const server = feedback?.errors[field.name];
  const errors = server ? [{ message: server }] : meta.errors;
  return {
    errors,
    isInvalid: Boolean(
      server ||
      ((meta.isBlurred ||
        feedback?.submitted ||
        (!feedback && meta.isTouched)) &&
        !meta.isValid),
    ),
  };
}

/** Props every field component shares. */
export type BaseFieldProps = {
  label: string;
  description?: string;
  /** Marks required fields visually and for assistive technology. */
  required?: boolean;
};
