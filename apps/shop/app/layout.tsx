import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@wuliuqi/ui/components/sonner";
import { getThemeInitScript } from "@wuliuqi/ui/lib/theme";
import { Footer } from "@/components/footer";
import { BrowsePositionTracker } from "@/components/browse-position-tracker";
import { Nav } from "@/components/nav";
import { SiteSchema } from "@/components/schema/site-schema";
import { SHOP_CONFIG } from "@/lib/config";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export const viewport: Viewport = {
  themeColor: [
    { color: "#ffffff", media: "(prefers-color-scheme: light)" },
    { color: "#0a0a0a", media: "(prefers-color-scheme: dark)" },
  ],
};

export const metadata: Metadata = {
  description: SHOP_CONFIG.siteDescription,
  metadataBase: new URL(SHOP_CONFIG.siteUrl),
  openGraph: {
    description: SHOP_CONFIG.siteDescription,
    locale: "zh_CN",
    siteName: SHOP_CONFIG.siteName,
    title: SHOP_CONFIG.siteName,
    type: "website",
  },
  title: {
    default: SHOP_CONFIG.siteName,
    template: `%s | ${SHOP_CONFIG.siteName}`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {getThemeInitScript(SHOP_CONFIG.themeStorageKey)}
        </Script>
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} flex min-h-dvh flex-col font-sans antialiased`}
      >
        <a
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2 focus:ring-ring"
          href="#main-content"
        >
          跳至正文内容
        </a>
        <SiteSchema />
        <BrowsePositionTracker />
        <Nav />
        <main className="flex min-w-0 flex-1 flex-col" id="main-content">
          {children}
        </main>
        <Footer />
        <Toaster />
        <Analytics />
        <Script
          defer
          src="https://cloud.umami.is/script.js"
          data-website-id="f213b873-9d4e-4228-9fe2-ac84f0c1ab58"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
