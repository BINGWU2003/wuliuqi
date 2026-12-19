"use client";
import { useState, useDeferredValue } from "react";
import { useQuery } from "@tanstack/react-query";
import { DEFAULT_GAME_KEY, EMAIL_BIND_STATUS } from "@wuliuqi/types";
import { fetchEmails } from "@/lib/client-api";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/icons";
export function EmailChoice({
  value,
  current,
  disabled,
  onChange,
}: {
  value: string;
  current?: string | null;
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState("");
  const q = useDeferredValue(text.trim());
  const emails = useQuery({
    queryKey: ["emails", "unbound", q],
    queryFn: () =>
      fetchEmails({
        game_key: DEFAULT_GAME_KEY,
        keyword: q || undefined,
        bind_status: EMAIL_BIND_STATUS.unbound,
        page: 1,
        limit: 20,
      }),
    enabled: open,
  });
  const select = (v: string) => {
    onChange(v);
    setOpen(false);
    setText("");
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            disabled={disabled}
            aria-label="绑定邮箱"
            variant="outline"
            className="w-full justify-between"
          />
        }
      >
        <span className="truncate">{value || "选择可用邮箱"}</span>
        <Icons.chevronDown />
      </PopoverTrigger>
      <PopoverContent align="start" className="p-0 w-[min(90vw,24rem)]">
        <Command shouldFilter={false}>
          <CommandInput
            value={text}
            onValueChange={setText}
            placeholder="搜索邮箱"
          />
          <CommandList>
            {value && (
              <CommandItem onSelect={() => select("")}>清空绑定</CommandItem>
            )}
            {current && (
              <CommandItem onSelect={() => select(current)}>
                当前 · {current}
              </CommandItem>
            )}
            <CommandEmpty>
              {emails.isFetching
                ? "正在搜索…"
                : emails.isError
                  ? "查询失败"
                  : "没有可用邮箱"}
            </CommandEmpty>
            {emails.data?.list.map((e) => (
              <CommandItem
                key={e.email}
                value={e.email}
                onSelect={() => select(e.email)}
              >
                {e.email}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
