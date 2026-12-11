"use client";

import { Button } from "@wuliuqi/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { ThemeToggle } from "@wuliuqi/ui/components/theme-toggle";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Coins,
  Flame,
  Gamepad2,
  Home,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { ShopFooter } from "@/components/shop-footer";
import { ShopLogo } from "@/components/shop-logo";

const quickSearchPresets = [
  { href: "/codm-account-page?mythic=5-9", label: "CODM 5+ 神话号", tag: "热门" },
  { href: "/codm-account-page?price=0-500", label: "¥500 内性价比", tag: "精选" },
  { href: "/sanguosha-account-page", label: "三国杀精选武将号", tag: "三国杀" },
  { href: "/recharge-section", label: "CODM CP 充值计算", tag: "工具" },
];

export function ShopFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isSanguoshaRoute = pathname.startsWith("/sanguosha");

  const [gamesMenuOpen, setGamesMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchText, setSearchText] = useState("");

  const gamesMenuRef = useRef<HTMLDivElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setGamesMenuOpen(false);
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setSearchFocused(false);
  }, [pathname]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (gamesMenuRef.current && !gamesMenuRef.current.contains(target)) {
        setGamesMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setGamesMenuOpen(false);
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function navigateSearch(targetPath: "/codm-account-page" | "/sanguosha-account-page") {
    const trimmed = searchText.trim();
    const href = trimmed
      ? `${targetPath}?q=${encodeURIComponent(trimmed)}`
      : targetPath;

    setSearchFocused(false);
    setMobileSearchOpen(false);
    router.push(href);
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    navigateSearch(
      isSanguoshaRoute ? "/sanguosha-account-page" : "/codm-account-page",
    );
  }

  const trimmedQuery = searchText.trim();

  return (
    <div className="flex min-h-screen flex-col">
      {/* Eldorado-style Full-Width Deep Charcoal Header */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-border bg-header/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
          {/* Left: Mobile Drawer Trigger + Brand + Desktop Mega-Menu */}
          <div className="flex items-center gap-2 lg:gap-4">
            <Button
              aria-label="打开导航菜单"
              className="size-9 rounded-lg lg:hidden"
              size="icon"
              type="button"
              variant="ghost"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={21} />
            </Button>

            <Link className="flex shrink-0 items-center" href="/">
              <ShopLogo size="md" />
            </Link>

            {/* Desktop Browse Games Mega-Dropdown + Primary Links */}
            <nav
              aria-label="主导航"
              className="hidden items-center gap-1 lg:flex"
            >
              <div className="relative" ref={gamesMenuRef}>
                <button
                  aria-expanded={gamesMenuOpen}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-foreground/90 transition-colors hover:bg-accent hover:text-foreground",
                    gamesMenuOpen && "bg-accent text-primary",
                  )}
                  type="button"
                  onClick={() => setGamesMenuOpen((open) => !open)}
                >
                  <Gamepad2 size={16} className="text-primary" />
                  <span>全部游戏</span>
                  <ChevronDown
                    className={cn(
                      "transition-transform",
                      gamesMenuOpen && "rotate-180",
                    )}
                    size={15}
                  />
                </button>

                {gamesMenuOpen ? (
                  <div className="absolute left-0 top-[calc(100%+8px)] z-50 w-[440px] rounded-2xl border border-border bg-popover p-3 shadow-2xl shadow-black/40">
                    <div className="mb-2 flex items-center justify-between px-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                        主营游戏市场
                      </span>
                      <Link
                        className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                        href="/account-section"
                        onClick={() => setGamesMenuOpen(false)}
                      >
                        游戏大厅
                        <ArrowRight size={12} />
                      </Link>
                    </div>

                    <div className="space-y-2">
                      <div className="rounded-xl border border-border/80 bg-card/80 p-3">
                        <div className="flex items-center gap-3">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
                            <Image
                              alt="CODM 国际服"
                              className="object-cover"
                              fill
                              sizes="40px"
                              src="/game-icons/codm-global.png"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-sm font-extrabold">
                              <span>CODM 国际服</span>
                              <span className="inline-flex items-center gap-0.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-primary">
                                <Flame size={10} />
                                热门
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <MegaSubLink
                                href="/codm-account-page"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                账号市场
                              </MegaSubLink>
                              <MegaSubLink
                                href="/codm-account-page?mythic=5-9"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                5+ 神话号
                              </MegaSubLink>
                              <MegaSubLink
                                href="/recharge-section"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                CP 充值
                              </MegaSubLink>
                              <MegaSubLink
                                href="/guide"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                新手指南
                              </MegaSubLink>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/80 bg-card/80 p-3">
                        <div className="flex items-center gap-3">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
                            <Image
                              alt="三国杀"
                              className="object-cover object-left"
                              fill
                              sizes="40px"
                              src="/game-icons/sanguosha.png"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold">三国杀</div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <MegaSubLink
                                href="/sanguosha-account-page"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                账号市场
                              </MegaSubLink>
                              <MegaSubLink
                                href="/sanguosha-account-page?sort=price_asc"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                低价优先
                              </MegaSubLink>
                              <MegaSubLink
                                href="/sanguosha-account-page?sort=price_desc"
                                onClick={() => setGamesMenuOpen(false)}
                              >
                                高配收藏
                              </MegaSubLink>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <TopLink
                active={pathname === "/recharge-section"}
                href="/recharge-section"
              >
                CP 充值
              </TopLink>
              <TopLink active={pathname === "/guide"} href="/guide">
                新手指南
              </TopLink>
            </nav>
          </div>

          {/* Center: Prominent Eldorado Global Search Bar with Live Suggestions */}
          <div
            className="relative hidden max-w-lg flex-1 sm:block"
            ref={searchBoxRef}
          >
            <form
              className={cn(
                "flex h-10 items-center rounded-xl border bg-background/90 pl-3 pr-1.5 transition-all",
                searchFocused
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border hover:border-foreground/30",
              )}
              onSubmit={handleSearchSubmit}
            >
              <Search
                className="mr-2 shrink-0 text-muted-foreground"
                size={16}
              />
              <input
                aria-label="全局搜索游戏账号编号、神话皮肤或标题"
                className="h-full w-full min-w-0 bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm"
                placeholder="搜账号编号、神话枪、三国杀武将..."
                type="text"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onFocus={() => setSearchFocused(true)}
              />
              {searchText ? (
                <button
                  aria-label="清空搜索"
                  className="mr-1 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                  type="button"
                  onClick={() => setSearchText("")}
                >
                  <X size={14} />
                </button>
              ) : null}
              <button
                aria-label="搜索"
                className="inline-flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-extrabold text-primary-foreground transition-colors hover:bg-primary/90"
                type="submit"
              >
                搜索
              </button>
            </form>

            {/* Live Autocomplete Dropdown */}
            {searchFocused ? (
              <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-xl border border-border bg-popover p-2 shadow-2xl shadow-black/40">
                {trimmedQuery ? (
                  <div className="space-y-1">
                    <button
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-accent"
                      type="button"
                      onClick={() => navigateSearch("/codm-account-page")}
                    >
                      <span className="flex items-center gap-2">
                        <Search className="text-primary" size={14} />
                        <span>
                          在 <strong className="text-foreground">CODM 账号</strong> 中搜索 “
                          <span className="text-primary">{trimmedQuery}</span>”
                        </span>
                      </span>
                      <ArrowRight size={13} className="text-muted-foreground" />
                    </button>
                    <button
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-accent"
                      type="button"
                      onClick={() => navigateSearch("/sanguosha-account-page")}
                    >
                      <span className="flex items-center gap-2">
                        <Search className="text-rose-400" size={14} />
                        <span>
                          在 <strong className="text-foreground">三国杀账号</strong> 中搜索 “
                          <span className="text-primary">{trimmedQuery}</span>”
                        </span>
                      </span>
                      <ArrowRight size={13} className="text-muted-foreground" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 p-1">
                    <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      热门快捷直达
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {quickSearchPresets.map((preset) => (
                        <Link
                          key={preset.href}
                          className="flex items-center justify-between rounded-lg border border-border/70 bg-card/80 px-2.5 py-2 text-xs font-semibold transition-colors hover:border-primary/50 hover:bg-accent"
                          href={preset.href}
                          onClick={() => setSearchFocused(false)}
                        >
                          <span className="truncate">{preset.label}</span>
                          <span className="ml-1.5 shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-primary">
                            {preset.tag}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Right Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              aria-expanded={mobileSearchOpen}
              aria-label="搜索账号"
              className="size-9 rounded-lg sm:hidden"
              size="icon"
              type="button"
              variant="ghost"
              onClick={() => setMobileSearchOpen((open) => !open)}
            >
              {mobileSearchOpen ? <X size={19} /> : <Search size={19} />}
            </Button>

            <ThemeToggle defaultTheme="dark" storageKey="wuliuqi-shop-theme" />

            <div className="hidden sm:block">
              <ContactOptionsButton label="联系卖家" variant="header" />
            </div>
          </div>
        </div>

        {/* Mobile Expandable Search Panel */}
        {mobileSearchOpen ? (
          <div className="border-t border-border bg-header px-3 py-3 shadow-xl sm:hidden">
            <form className="space-y-2.5" onSubmit={handleSearchSubmit}>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 text-muted-foreground"
                  size={15}
                />
                <input
                  ref={mobileInputRef}
                  aria-label="搜索账号编号或关键词"
                  className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="搜编号、神话枪、三国杀武将..."
                  type="text"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                />
                {searchText ? (
                  <button
                    aria-label="清空"
                    className="absolute right-2.5 grid size-6 place-items-center text-muted-foreground"
                    type="button"
                    onClick={() => setSearchText("")}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>

              {trimmedQuery ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    className="h-9 rounded-lg bg-primary text-xs font-extrabold text-primary-foreground hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground"
                    type="button"
                    onClick={() => navigateSearch("/codm-account-page")}
                  >
                    搜 CODM 账号
                  </Button>
                  <Button
                    className="h-9 rounded-lg text-xs font-bold"
                    type="button"
                    variant="outline"
                    onClick={() => navigateSearch("/sanguosha-account-page")}
                  >
                    搜三国杀账号
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {quickSearchPresets.map((preset) => (
                    <Link
                      key={preset.href}
                      className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground/90"
                      href={preset.href}
                      onClick={() => setMobileSearchOpen(false)}
                    >
                      {preset.label}
                    </Link>
                  ))}
                </div>
              )}
            </form>
          </div>
        ) : null}
      </header>

      {/* Mobile Eldorado Slide-Out Navigation Drawer */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          className="w-[84vw] max-w-xs border-r border-border bg-header p-0"
          side="left"
        >
          <SheetHeader className="border-b border-border px-4 py-4 text-left">
            <SheetTitle className="flex items-center">
              <ShopLogo size="sm" />
            </SheetTitle>
            <SheetDescription className="text-xs">
              CODM & 三国杀官方自营账号市场
            </SheetDescription>
          </SheetHeader>

          <div className="flex h-[calc(100%-5.25rem)] flex-col justify-between overflow-y-auto p-4">
            <div className="space-y-5">
              {/* Primary Navigation */}
              <div className="space-y-1">
                <DrawerNavLink
                  active={pathname === "/"}
                  href="/"
                  icon={<Home size={16} />}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  首页门户
                </DrawerNavLink>
                <DrawerNavLink
                  active={pathname === "/account-section"}
                  href="/account-section"
                  icon={<Gamepad2 size={16} />}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  全部游戏大厅
                </DrawerNavLink>
              </div>

              {/* Games Directory */}
              <div className="space-y-2 border-t border-border pt-4">
                <div className="px-2 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                  游戏账号市场
                </div>
                <Link
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-2.5 transition-colors",
                    pathname === "/codm-account-page"
                      ? "border-primary/60 bg-primary/10"
                      : "border-border/80 bg-card",
                  )}
                  href="/codm-account-page"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span className="relative size-9 shrink-0 overflow-hidden rounded-lg">
                    <Image
                      alt="CODM"
                      className="object-cover"
                      fill
                      sizes="36px"
                      src="/game-icons/codm-global.png"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold">CODM 国际服</div>
                    <div className="text-[11px] text-muted-foreground">
                      神话 / 传说皮肤多维筛选
                    </div>
                  </div>
                  <ArrowRight size={14} className="text-muted-foreground" />
                </Link>

                <Link
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-2.5 transition-colors",
                    pathname === "/sanguosha-account-page"
                      ? "border-primary/60 bg-primary/10"
                      : "border-border/80 bg-card",
                  )}
                  href="/sanguosha-account-page"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span className="relative size-9 shrink-0 overflow-hidden rounded-lg">
                    <Image
                      alt="三国杀"
                      className="object-cover object-left"
                      fill
                      sizes="36px"
                      src="/game-icons/sanguosha.png"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold">三国杀</div>
                    <div className="text-[11px] text-muted-foreground">
                      史诗武将与精品皮肤号
                    </div>
                  </div>
                  <ArrowRight size={14} className="text-muted-foreground" />
                </Link>
              </div>

              {/* Tools & Guides */}
              <div className="space-y-1 border-t border-border pt-4">
                <div className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                  服务与工具
                </div>
                <DrawerNavLink
                  active={pathname === "/recharge-section"}
                  href="/recharge-section"
                  icon={<Coins size={16} />}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  CODM CP 充值计算器
                </DrawerNavLink>
                <DrawerNavLink
                  active={pathname === "/guide"}
                  href="/guide"
                  icon={<BookOpen size={16} />}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  购号与下载指南
                </DrawerNavLink>
                <DrawerNavLink
                  active={false}
                  href="/codm-account-page?mythic=5-9"
                  icon={<Sparkles size={16} />}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  5+ 神话精选直达
                </DrawerNavLink>
              </div>
            </div>

            {/* Bottom Contact + Escrow Box */}
            <div className="mt-6 space-y-3 border-t border-border pt-4">
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck size={15} />
                <span>闲鱼平台担保交易</span>
              </div>
              <ContactOptionsButton label="联系官方卖家" variant="full" />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Main Page Canvas */}
      <div className="flex-1 pt-14 sm:pt-16">{children}</div>

      <ShopFooter />
    </div>
  );
}

function TopLink({
  active,
  children,
  href,
}: {
  active: boolean;
  children: ReactNode;
  href: string;
}) {
  return (
    <Link
      className={cn(
        "rounded-lg px-3 py-2 text-sm font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
        active && "bg-primary/12 text-foreground",
      )}
      href={href}
    >
      {children}
    </Link>
  );
}

function MegaSubLink({
  children,
  href,
  onClick,
}: {
  children: ReactNode;
  href: string;
  onClick: () => void;
}) {
  return (
    <Link
      className="rounded-md border border-border/80 bg-background/80 px-2 py-1 text-[11px] font-semibold text-foreground/90 transition-colors hover:border-primary/60 hover:text-primary"
      href={href}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

function DrawerNavLink({
  active,
  children,
  href,
  icon,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  href: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <Link
      className={cn(
        "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-foreground/90 hover:bg-accent",
      )}
      href={href}
      onClick={onClick}
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
