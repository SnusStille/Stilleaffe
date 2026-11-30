import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Label Lab — Sales Performance',
    short_name: 'Label Lab',
    description: 'Internt sales performance-system för teamet bakom ViPo Säkerhetstjänster.',
    start_url: '/',
    display: 'standalone',
    background_color: '#080B10',
    theme_color: '#080B10',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
