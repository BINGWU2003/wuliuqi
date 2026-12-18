"use client";

import {
  useEffect,
  useCallback,
  useId,
  useRef,
  useState,
  useImperativeHandle,
  type Ref,
  type ComponentProps,
} from "react";
import { useStore, type AnyFormApi } from "@tanstack/react-form";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field";
import { ApiError, mapFormError, type FieldMessages } from "@/lib/validation";
import { ServerErrors } from "@/lib/form-context";

export function focusFirstError(root: HTMLElement | null) {
  requestAnimationFrame(() => {
    const element =
      root?.querySelector<HTMLElement>(
        '[aria-invalid="true"]:not(:disabled)',
      ) ?? root?.querySelector<HTMLElement>("[data-form-error]");
    if (!element) return;
    const target = element.matches("input,textarea,button,[tabindex]")
      ? element
      : (element.querySelector<HTMLElement>(
          "input:not(:disabled),button:not(:disabled),[tabindex]",
        ) ?? element);
    target.focus({ preventScroll: true });
    element.scrollIntoView({ block: "center", inline: "nearest" });
  });
}

export function FormAlert({ message }: { message?: string }) {
  return message ? (
    <Alert
      className="col-span-full basis-full"
      variant="destructive"
      tabIndex={-1}
      data-form-error=""
    >
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  ) : null;
}

function useServerErrors() {
  const [errors, setErrors] = useState<{
    fields: FieldMessages;
    message: string;
  }>({ fields: {}, message: "" });
  const clear = useCallback((name?: string) => {
    setErrors((old) => {
      if (!name) return { fields: {}, message: "" };
      if (!old.fields[name] && !old.message) return old;
      const fields = { ...old.fields };
      delete fields[name];
      return { fields, message: "" };
    });
  }, []);
  function report(error: unknown, names: string[], root: HTMLElement | null) {
    if (!(error instanceof ApiError) || error.status >= 500) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "请求失败，请检查网络后重试",
      );
      return;
    }
    setErrors(mapFormError(error, names));
    focusFirstError(root);
  }
  return { ...errors, clear, report };
}

export type FormErrorHandle = { report: (error: unknown) => void };

export function ValidatedForm({
  form,
  errorsRef,
  children,
  ...props
}: Omit<ComponentProps<"form">, "onSubmit"> & {
  form: AnyFormApi;
  errorsRef?: Ref<FormErrorHandle>;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const server = useServerErrors();
  function report(error: unknown) {
    const names = Object.keys(form.fieldInfo).filter(
      (name) => form.fieldInfo[name]?.instance,
    );
    server.report(error, names, ref.current);
  }
  useImperativeHandle(errorsRef, () => ({ report }));
  const attempts = useStore(form.store, (s) => s.submissionAttempts);
  return (
    <form
      {...props}
      ref={ref}
      noValidate
      onBlurCapture={() => {
        void form.validate("change");
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        server.clear();
        try {
          await form.handleSubmit();
          if (!form.state.isValid) focusFirstError(ref.current);
        } catch (error) {
          report(error);
        }
      }}
    >
      <ServerErrors.Provider
        value={{
          errors: server.fields,
          clear: server.clear,
          submitted: attempts > 0,
        }}
      >
        <FormAlert message={server.message} />
        {children}
      </ServerErrors.Provider>
    </form>
  );
}

export function useManualValidation(local: FieldMessages, active = true) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [blurred, setBlurred] = useState<Record<string, boolean>>({});
  const server = useServerErrors();
  function message(name: string) {
    return ((submitted || blurred[name]) && local[name]) || server.fields[name];
  }
  function control(name: string, required = false) {
    const invalid = Boolean(message(name));
    return {
      "data-field": name,
      "aria-required": required || undefined,
      "aria-invalid": invalid,
      "aria-describedby": invalid ? id + name : undefined,
      onBlur: () => setBlurred((old) => ({ ...old, [name]: true })),
      onInput: () => server.clear(name),
    };
  }
  function hint(name: string) {
    return <FieldError id={id + name}>{message(name)}</FieldError>;
  }
  const clear = server.clear;
  useEffect(() => {
    if (!active) {
      setSubmitted(false);
      setBlurred({});
      clear();
    }
  }, [active, clear]);
  function validate() {
    setSubmitted(true);
    server.clear();
    if (Object.keys(local).length) {
      focusFirstError(root.current);
      return false;
    }
    return true;
  }
  function report(error: unknown) {
    const names = Array.from(
      root.current?.querySelectorAll<HTMLElement>(
        "[data-field]:not(:disabled)",
      ) ?? [],
      (node) => node.dataset.field!,
    );
    server.report(error, names, root.current);
  }
  return {
    root,
    control,
    hint,
    validate,
    report,
    clear: server.clear,
    alert: <FormAlert message={server.message} />,
  };
}
