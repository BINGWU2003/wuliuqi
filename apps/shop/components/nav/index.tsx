import { ThemeToggle } from "@wuliuqi/ui/components/theme-toggle";
import Link from "next/link";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { MobileMenu } from "@/components/nav/mobile-menu";
import { QuickLinks } from "@/components/nav/quick-links";
import { SearchModal } from "@/components/nav/search-modal";
import { Container } from "@/components/ui/container";
import { SHOP_CONFIG } from "@/lib/config";

export function Nav() {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-border/70 bg-background/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
      <Container className="flex h-16 items-center gap-3 md:gap-6">
        <MobileMenu />

        <Link
          className="flex shrink-0 items-center gap-2.5 text-foreground transition-opacity hover:opacity-80"
          href="/"
        >
          <span className="text-lg font-semibold tracking-tight md:text-xl">
            {SHOP_CONFIG.siteName}
          </span>
        </Link>

        <nav aria-label="主导航" className="flex items-center">
          <QuickLinks />
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <SearchModal />
          <ContactOptionsButton variant="nav" />
          <ThemeToggle storageKey={SHOP_CONFIG.themeStorageKey} />
        </div>
      </Container>
    </header>
  );
}
