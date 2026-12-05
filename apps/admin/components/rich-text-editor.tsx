"use client";

import { Button } from "@wuliuqi/ui/components/button";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Bold, ListOrdered, Pilcrow } from "lucide-react";
import { useEffect, useRef } from "react";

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
    if (readOnly) {
      return;
    }

    document.execCommand(name);
    onChange(editorRef.current?.innerHTML ?? "");
  }

  return (
    <div className="overflow-hidden rounded-md border border-input bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/30">
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface-subtle/50 px-1.5 py-1">
          <Button
            aria-label="加粗"
            className="size-7 text-muted-foreground hover:text-foreground"
            size="icon-sm"
            title="加粗"
            type="button"
            variant="ghost"
            onClick={() => command("bold")}
          >
            <Bold className="size-3.5" />
          </Button>
          <Button
            aria-label="有序列表"
            className="size-7 text-muted-foreground hover:text-foreground"
            size="icon-sm"
            title="有序列表"
            type="button"
            variant="ghost"
            onClick={() => command("insertOrderedList")}
          >
            <ListOrdered className="size-3.5" />
          </Button>
          <Button
            aria-label="清除格式"
            className="size-7 text-muted-foreground hover:text-foreground"
            size="icon-sm"
            title="清除格式"
            type="button"
            variant="ghost"
            onClick={() => command("removeFormat")}
          >
            <Pilcrow className="size-3.5" />
          </Button>
        </div>
      ) : null}
      <div
        ref={editorRef}
        className={cn(
          "min-h-36 break-words px-3 py-2.5 text-xs leading-6 outline-none",
          "empty:before:text-muted-foreground empty:before:content-['请输入账号描述...']",
        )}
        contentEditable={!readOnly}
        role="textbox"
        suppressContentEditableWarning
        onBlur={() => {
          if (!readOnly) {
            onChange(editorRef.current?.innerHTML ?? "");
          }
        }}
        onInput={() => {
          if (!readOnly) {
            onChange(editorRef.current?.innerHTML ?? "");
          }
        }}
      />
    </div>
  );
}
