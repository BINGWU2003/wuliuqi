import type { MetadataRoute } from "next";
import { SHOP_CONFIG } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      allow: "/",
      disallow: ["/api/"],
      userAgent: "*",
    },
    sitemap: `${SHOP_CONFIG.siteUrl}/sitemap.xml`,
  };
}
