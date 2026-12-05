import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@wuliuqi/ui/components/sonner";
import { getThemeInitScript } from "@wuliuqi/ui/lib/theme";
import { ShopFrame } from "@/components/shop-frame";
import { PostHogProvider } from "@/components/posthog-provider";
import "./globals.css";

const rubik = localFont({
  src: "./fonts/RubikVF.woff2",
  weight: "300 900",
  variable: "--font-rubik",
  display: "swap",
});

const robotoMono = localFont({
  src: "./fonts/RobotoMonoVF.woff2",
  weight: "100 700",
  variable: "--font-roboto-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "五六七手游店",
  description: "CODM 账号展示、筛选和购买指引",
};

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {getThemeInitScript("wuliuqi-shop-theme")}
        </Script>
      </head>
      <body
        className={`${rubik.variable} ${robotoMono.variable} font-sans antialiased`}
      >
        <PostHogProvider>
          <ShopFrame>{children}</ShopFrame>
          {modal}
        </PostHogProvider>
        <Toaster />
        <Analytics />
      </body>
    </html>
  );
}
