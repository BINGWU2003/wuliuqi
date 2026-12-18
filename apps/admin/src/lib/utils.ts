import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function scrollPageToTop() {
  if (typeof window === "undefined") return;
  const scroller = document.querySelector<HTMLElement>(
    '[data-slot="page-scroller"]',
  );
  if (scroller && scroller.scrollTop > 0) {
    scroller.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (window.scrollY > 0) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}
