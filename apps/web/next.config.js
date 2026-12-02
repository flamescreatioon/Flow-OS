/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [],
  experimental: {
    optimizePackageImports: [],
    agentUpgrade: "security",
  },
};

module.exports = nextConfig;