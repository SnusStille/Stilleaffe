import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'StilleAffe — Sales Studio',
    short_name: 'StilleAffe',
    description: 'Sales performance-studio för teamet bakom ViPo Säkerhetstjänster.',
    start_url: '/',
    display: 'standalone',
    background_color: '#080B10',
    theme_color: '#080B10',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
