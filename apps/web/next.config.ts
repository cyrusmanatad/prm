import type { NextConfig } from 'next';

const config: NextConfig = {
    output: 'export',
    transpilePackages: ['@weavdash/ui'],
    agentRules: false,
    experimental: { agentUpgrade: false },
};

export default config;
