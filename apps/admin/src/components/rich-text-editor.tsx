"use client";

import { useEffect, useRef } from "react";
import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RichTextEditor({
  readOnly = false,
  value,
  onChange,
}: {
  readOnly?: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.innerHTML !== value) {
      editor.innerHTML = value;
    }
  }, [value]);

  function command(name: string) {
    if (readOnly) return;
    document.execCommand(name);
    onChange(editorRef.current?.innerHTML ?? "");
  }

  return (
    <div className="border-input bg-background overflow-hidden rounded-lg border">
      {!readOnly ? (
        <div className="border-border flex flex-wrap items-center gap-1 border-b p-1">
          <Button
            aria-label="加粗"
            size="icon-sm"
            title="加粗"
            type="button"
            variant="ghost"
            onClick={() => command("bold")}
          >
            <Icons.bold className="size-4" />
          </Button>
          <Button
            aria-label="有序列表"
            size="icon-sm"
            title="有序列表"
            type="button"
            variant="ghost"
            onClick={() => command("insertOrderedList")}
          >
            <Icons.listNumbers className="size-4" />
          </Button>
          <Button
            aria-label="清除格式"
            size="icon-sm"
            title="清除格式"
            type="button"
            variant="ghost"
            onClick={() => command("removeFormat")}
          >
            <Icons.text className="size-4" />
          </Button>
        </div>
      ) : null}
      <div
        ref={editorRef}
        className={cn(
          "min-h-36 break-words px-3 py-2 text-sm leading-7 outline-none",
          "empty:before:text-muted-foreground empty:before:content-['请输入账号描述']",
        )}
        contentEditable={!readOnly}
        role="textbox"
        suppressContentEditableWarning
        onBlur={() => {
          if (!readOnly) onChange(editorRef.current?.innerHTML ?? "");
        }}
        onInput={() => {
          if (!readOnly) onChange(editorRef.current?.innerHTML ?? "");
        }}
      />
    </div>
  );
}
