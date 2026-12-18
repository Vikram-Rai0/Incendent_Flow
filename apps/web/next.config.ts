import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // AuthProvider (root layout) waits for the session check on the client before it
    // renders any page, so Next 16 dev validation reports every page as "dropped from
    // rendering". Only validate pages that opt in with `export const instant`.
    instantInsights: { validationLevel: "manual-warning" },
  },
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

  // Forward /api/* to the real API, so the browser only ever talks to one
  // domain for REST calls. Only active when API_URL is set, so normal local
  // development (which calls the API directly) is unaffected.
  async rewrites() {
    const apiUrl = process.env.API_URL;
    if (!apiUrl) return [];
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
};

export default nextConfig;