"use client";

import { cn } from "@wuliuqi/ui/lib/utils";
import { useId } from "react";

export function ShopLogoMark({
  className,
  size = 36,
}: {
  className?: string;
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const shieldBgId = `shop-logo-bg-${uid}`;
  const goldGradId = `shop-logo-gold-${uid}`;
  const emeraldGradId = `shop-logo-emerald-${uid}`;
  const sheenId = `shop-logo-sheen-${uid}`;

  return (
    <svg
      aria-hidden="true"
      className={cn("shrink-0 select-none", className)}
      fill="none"
      height={size}
      viewBox="0 0 64 64"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={shieldBgId}
          x1="32"
          x2="32"
          y1="4"
          y2="60"
        >
          <stop offset="0%" stopColor="#26262E" />
          <stop offset="55%" stopColor="#16161B" />
          <stop offset="100%" stopColor="#0E0E12" />
        </linearGradient>

        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={goldGradId}
          x1="12"
          x2="52"
          y1="6"
          y2="56"
        >
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="48%" stopColor="#FFC205" />
          <stop offset="100%" stopColor="#E59200" />
        </linearGradient>

        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={emeraldGradId}
          x1="27"
          x2="37"
          y1="46"
          y2="55"
        >
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>

        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={sheenId}
          x1="32"
          x2="32"
          y1="6"
          y2="28"
        >
          <stop offset="0%" stopColor="#FFC205" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFC205" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer Account Vault Shield Crest */}
      <path
        d="M32 4.5L51 9Q56 10.5 56 16L54.5 36.5Q54 45 46 50.5L34.8 58.3Q32 60.2 29.2 58.3L18 50.5Q10 45 9.5 36.5L8 16Q8 10.5 13 9Z"
        fill={`url(#${shieldBgId})`}
        stroke={`url(#${goldGradId})`}
        strokeLinejoin="round"
        strokeWidth="2.6"
      />

      {/* Top Subtle Metallic Sheen */}
      <path
        d="M32 6.8L49.8 11Q53.5 12.1 53.5 16.2L52.8 26.5H11.2L10.5 16.2Q10.5 12.1 14.2 11Z"
        fill={`url(#${sheenId})`}
      />

      {/* Inner Tactical Rim */}
      <path
        d="M32 7.8L48.7 11.8Q52.4 12.9 52.4 16.8L51.1 35.8Q50.6 43 43.8 47.8L34.1 54.6Q32 56 29.9 54.6L20.2 47.8Q13.4 43 12.9 35.8L11.6 16.8Q11.6 12.9 15.3 11.8Z"
        stroke="#FFFFFF"
        strokeOpacity="0.09"
        strokeWidth="1"
      />

      {/* Gaming Controller Silhouette Crown */}
      <path
        d="M25.5 13.5H38.5Q42.8 13.5 43.8 17.5L44.4 20.6Q44.8 22.8 42.6 23Q40.6 23.2 39.2 21.2L37.8 19.6H26.2L24.8 21.2Q23.4 23.2 21.4 23Q19.2 22.8 19.6 20.6L20.2 17.5Q21.2 13.5 25.5 13.5Z"
        fill={`url(#${goldGradId})`}
      />
      {/* Controller D-Pad */}
      <path
        d="M23.5 16.9H26.7M25.1 15.3V18.5"
        stroke="#141418"
        strokeLinecap="round"
        strokeWidth="1.25"
      />
      {/* Controller Action Buttons */}
      <circle cx="38.1" cy="16.1" fill="#141418" r="0.95" />
      <circle cx="40.1" cy="17.8" fill="#141418" r="0.95" />

      {/* Custom Geometric Esports "567" */}
      {/* "5" */}
      <path
        d="M23.6 28.2H16.0L15.6 34.3H21.1Q23.9 34.3 23.9 37.5V38.8Q23.9 42 20.8 42H15.6"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.2"
      />
      {/* "6" */}
      <path
        d="M35.6 28.2H30.8Q27.8 28.2 27.8 31.4V38.8Q27.8 42 31.0 42H33.4Q36.4 42 36.4 38.8V37.4Q36.4 34.4 33.4 34.4H28.3"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.2"
      />
      {/* "7" highlighted in Eldorado Gold */}
      <path
        d="M40.0 28.2H48.4L42.5 42"
        stroke={`url(#${goldGradId})`}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.3"
      />

      {/* Bottom Verified Account Escrow Accent */}
      <path
        d="M21 47.4L25.6 50.2M43 47.4L38.4 50.2"
        stroke="#FFC205"
        strokeLinecap="round"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <path
        d="M28.6 49.8L31.1 52.3L35.7 47.4"
        stroke={`url(#${emeraldGradId})`}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </svg>
  );
}

export function ShopLogo({
  className,
  showSubtitle = false,
  size = "md",
}: {
  className?: string;
  showSubtitle?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const iconSize = size === "lg" ? 42 : size === "sm" ? 32 : 36;

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <ShopLogoMark size={iconSize} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-black tracking-tight text-foreground",
            size === "lg"
              ? "text-base sm:text-lg"
              : size === "sm"
                ? "text-sm"
                : "text-[15px] sm:text-base",
          )}
        >
          五六七<span className="text-primary">手游店</span>
        </span>
        {showSubtitle ? (
          <span className="mt-1 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            567 GAME ACCOUNTS
          </span>
        ) : null}
      </span>
    </span>
  );
}
