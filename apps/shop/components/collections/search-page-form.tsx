"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SHOP_CONFIG } from "@/lib/config";
import {
  buildSearchHref,
  type CollectionFilterState,
} from "@/lib/shop-filters";

export function SearchPageForm({
  filters,
}: {
  filters: CollectionFilterState;
}) {
  const router = useRouter();
  const [value, setValue] = useState(filters.keyword);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    router.push(buildSearchHref(value, filters));
  }

  return (
    <form
      className="flex max-w-xl items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2 transition-colors focus-within:ring-2 focus-within:ring-ring/50"
      onSubmit={handleSubmit}
    >
      <Search className="size-4 shrink-0 text-muted-foreground" />
      <input
        aria-label="搜索账号关键词或编号"
        className="h-10 min-w-0 flex-1 bg-transparent text-base sm:text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
        maxLength={SHOP_CONFIG.searchTermMaxLength}
        placeholder="输入账号编号、神话/传说、武将名..."
        enterKeyHint="search"
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {value ? (
        <button
          aria-label="清空搜索词"
          className="flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          type="button"
          onClick={() => {
            setValue("");
            router.push("/search");
          }}
        >
          <X className="size-4" />
        </button>
      ) : null}
      <button
        className="h-10 shrink-0 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
        type="submit"
      >
        搜索
      </button>
    </form>
  );
}
