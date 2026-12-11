import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@wuliuqi/ui/components/sonner";
import { getThemeInitScript } from "@wuliuqi/ui/lib/theme";
import { ShopFrame } from "@/components/shop-frame";
import { PostHogProvider } from "@/components/posthog-provider";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "五六七手游店 | CODM & 三国杀精品账号交易平台",
  description:
    "参考国际交易市场体验打造的 CODM 国际服与三国杀精品账号交易平台，支持多维筛选、实拍验号与闲鱼担保交易。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {getThemeInitScript("wuliuqi-shop-theme", "dark")}
        </Script>
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
      >
        <PostHogProvider>
          <ShopFrame>{children}</ShopFrame>
        </PostHogProvider>
        <Toaster />
        <Analytics />
      </body>
    </html>
  );
}
