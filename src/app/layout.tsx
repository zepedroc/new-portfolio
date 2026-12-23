import { Analytics } from '@vercel/analytics/react';
import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';

import Navigation from '@/components/Navigation';
import { ServiceHatch } from '@/components/hatch/ServiceHatch';
import { PageTurnProvider } from '@/components/page-turn/PageTurnProvider';

import { SITE_URL } from '@/lib/site-url';

import '@/index.css';

// Both are fetched when the site is built and served from it. Each is one variable file, which
// holds every weight the pages use. `--font-sans` and `--font-mono` in index.css point at them.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
// Until it arrives, Next would stand Arial in for it, resized to match. Not for this one: a
// monospace is better stood in for by the system's own, which `--font-mono` goes on to name.
const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
  adjustFontFallback: false,
});

const DESCRIPTION =
  'José Mota, software developer in Vila Real, Portugal: his missions so far, his side missions, an assistant to ask about him, and a way to reach him.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { template: '%s · José Mota', default: 'José Mota' },
  description: DESCRIPTION,
  // The picture a shared link shows is `opengraph-image.png`, beside this file.
  openGraph: { type: 'website', siteName: 'José Mota', title: 'José Mota', description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: 'José Mota', description: DESCRIPTION },
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
    // The favicon drawn at 180 pixels, square: iOS takes no SVG for the home screen, and rounds
    // the corners itself.
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetBrainsMono.variable}`}>
      <body>
        <Analytics />
        <ServiceHatch />
        <PageTurnProvider header={<Navigation />}>{children}</PageTurnProvider>
      </body>
    </html>
  );
}
