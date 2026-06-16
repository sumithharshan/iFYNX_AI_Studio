import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the large ESM-only pi-ai SDK (and its deps) out of the bundled server
  // output. It is loaded at runtime in Node, reducing bundle size + cold starts.
  serverExternalPackages: ["@earendil-works/pi-ai"],
};

export default nextConfig;
