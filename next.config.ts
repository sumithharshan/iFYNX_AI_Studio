import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  eslint: {
    // eslint-config-next peer deps may lag; don't block production/CF builds on lint.
    ignoreDuringBuilds: true,
  },
  // Keep the large ESM-only pi-ai SDK (and its deps) out of the bundled server
  // output. It is loaded at runtime in Node, reducing bundle size + cold starts.
  serverExternalPackages: ["@earendil-works/pi-ai"],
};

export default nextConfig;

initOpenNextCloudflareForDev();
