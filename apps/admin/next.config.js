/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    const platformHeaders = [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [
      {
        source: "/platform",
        headers: platformHeaders,
      },
      {
        source: "/dashboard/platform",
        headers: platformHeaders,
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
