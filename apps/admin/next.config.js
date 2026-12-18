/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: "/platform",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  transpilePackages: [
    "@wuliuqi/auth",
    "@wuliuqi/xianyu",
    "@wuliuqi/db",
    "@wuliuqi/domain",
    "@wuliuqi/storage",
    "@wuliuqi/types",
    "@wuliuqi/ui",
    "@wuliuqi/utils",
    "@wuliuqi/validators",
  ],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
