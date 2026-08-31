/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.NEXT_OUTPUT === "export" ? "export" : undefined,
  images: process.env.NEXT_OUTPUT === "export" ? { unoptimized: true } : undefined,
  // The deployed Next app owns API routes. The native bundle contains only the
  // offline client shell and talks to that deployment over HTTPS, so route
  // handlers must not be included in Next's static-export pass.
  pageExtensions: process.env.NEXT_OUTPUT === "export" ? ["tsx", "jsx"] : undefined,
};

export default nextConfig;
