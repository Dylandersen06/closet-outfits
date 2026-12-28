/** @type {import('next').NextConfig} */
const nextConfig = {
  // Which build this is, so open copies of the app can notice an update and reload.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' },
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
  },
};

export default nextConfig;
