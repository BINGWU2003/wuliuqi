import type { MetadataRoute } from "next";
import { COLLECTION_HANDLES, SHOP_CONFIG } from "@/lib/config";
import { getSitemapAccounts } from "@/lib/server/catalog";
import { buildAccountHref, buildCollectionHref } from "@/lib/shop-filters";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    {
      changeFrequency: "daily",
      priority: 1,
      url: SHOP_CONFIG.siteUrl,
    },
    ...COLLECTION_HANDLES.map((handle) => ({
      changeFrequency: "daily" as const,
      priority: 0.9,
      url: `${SHOP_CONFIG.siteUrl}${buildCollectionHref(handle)}`,
    })),
    {
      changeFrequency: "weekly",
      priority: 0.7,
      url: `${SHOP_CONFIG.siteUrl}/recharge`,
    },
    {
      changeFrequency: "weekly",
      priority: 0.6,
      url: `${SHOP_CONFIG.siteUrl}/guide`,
    },
  ];

  const accounts = await getSitemapAccounts();
  const accountPages: MetadataRoute.Sitemap = accounts.map((account) => ({
    changeFrequency: "daily",
    ...(account.updatedAt ? { lastModified: new Date(account.updatedAt) } : {}),
    priority: 0.8,
    url: `${SHOP_CONFIG.siteUrl}${buildAccountHref(account.gameKey, account.id)}`,
  }));

  return [...staticPages, ...accountPages];
}
