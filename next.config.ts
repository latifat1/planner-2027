import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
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
};

/**
 * Development only: other hostnames allowed to load the dev server's assets
 * (JS, hot reload). Without it, a phone on the local network gets the HTML but
 * the page never becomes interactive. Hostnames only, no scheme or port.
 */
const DEV_ORIGINS = ["10.10.10.16"];

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return { ...nextConfig, allowedDevOrigins: DEV_ORIGINS };
  }
  return nextConfig;
}
