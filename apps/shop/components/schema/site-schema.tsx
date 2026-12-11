import { SHOP_CONFIG } from "@/lib/config";

export function SiteSchema() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    description: SHOP_CONFIG.siteDescription,
    name: SHOP_CONFIG.siteName,
    potentialAction: {
      "@type": "SearchAction",
      "query-input": "required name=search_term_string",
      target: `${SHOP_CONFIG.siteUrl}/search?q={search_term_string}`,
    },
    url: SHOP_CONFIG.siteUrl,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

export function BreadcrumbSchema({
  items,
}: {
  items: Array<{ name: string; path: string }>;
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      item: `${SHOP_CONFIG.siteUrl}${item.path}`,
      name: item.name,
      position: index + 1,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
