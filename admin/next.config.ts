import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // packages/shared ships TypeScript source.
  transpilePackages: ['@kaki/shared'],
  poweredByHeader: false,
};

export default config;
