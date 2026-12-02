import { Analytics } from '@vercel/analytics/react';
import { Inter, JetBrains_Mono } from 'next/font/google';

import Navigation from '@/components/Navigation';
import { ServiceHatch } from '@/components/hatch/ServiceHatch';
import { PageTurnProvider } from '@/components/page-turn/PageTurnProvider';
import { Toaster as SonnerToaster } from '@/components/ui/sonner';
import { Toaster as AppToaster } from '@/components/ui/toaster';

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

export const metadata = {
  title: 'José Mota',
  description: 'Portfolio',
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/favicon.svg' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetBrainsMono.variable}`}>
      <body>
        <Analytics />
        <ServiceHatch />
        <PageTurnProvider header={<Navigation />}>{children}</PageTurnProvider>
        <AppToaster />
        <SonnerToaster />
      </body>
    </html>
  );
}
