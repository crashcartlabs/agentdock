/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@agentdock/shared"],
  experimental: {
    typedRoutes: false
  }
};

export default nextConfig;
