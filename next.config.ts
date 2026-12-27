import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    // The Basement Easter egg (/basement + its static game module) is unlisted:
    // keep it out of search indexes and archives without touching any other route.
    const noIndex = {
      key: "X-Robots-Tag",
      value: "noindex, nofollow, noarchive",
    };
    return [
      { source: "/basement", headers: [noIndex] },
      { source: "/basement/:path*", headers: [noIndex] },
      { source: "/arcade", headers: [noIndex] },
      { source: "/arcade/:path*", headers: [noIndex] },
    ];
  },
};

export default nextConfig;
