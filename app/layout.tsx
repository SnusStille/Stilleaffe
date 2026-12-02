import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import type { Metadata, Viewport } from 'next';
import { CookieProvider } from '@/components/cookie-consent';
import './globals.css';
import './stilleaffe-visual-master.css';

export const metadata: Metadata = {
  title: { default: 'StilleAffe — Sales Studio', template: '%s · StilleAffe' },
  description:
    'StilleAffe är teamets interna sales performance-studio för månadsresultat, säljtakt, prognoser och utveckling.',
  applicationName: 'StilleAffe',
  keywords: ['StilleAffe', 'sales performance', 'ViPo', 'Brandkollen', 'Konsumentkollen'],
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: 'StilleAffe — Sales Studio',
    description: 'Sales performance-studio för teamet bakom ViPo Säkerhetstjänster.',
    type: 'website',
    siteName: 'StilleAffe',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#06080C',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" style={{ colorScheme: 'dark' }}>
      <body>
        <div className="bg_ambient" aria-hidden="true">
          <span className="bg_glow bg_glow-a" />
          <span className="bg_glow bg_glow-b" />
          <span className="bg_grid" />
        </div>
        <CookieProvider>{children}</CookieProvider>
      </body>
    </html>
  );
}
