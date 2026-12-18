import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    output: "export",
    transpilePackages: ["@weavdash/ui"],
};

export default nextConfig;
