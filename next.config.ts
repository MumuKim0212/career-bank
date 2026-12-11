import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Resume uploads (PDF/DOCX) go through a Server Action; default limit is 1MB.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};

export default nextConfig;
