import { Analytics } from '@vercel/analytics/react';

import Navigation from '@/components/Navigation';
import { PageTurnProvider } from '@/components/page-turn/PageTurnProvider';
import { Toaster as SonnerToaster } from '@/components/ui/sonner';
import { Toaster as AppToaster } from '@/components/ui/toaster';

import '@/index.css';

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
    <html lang="en">
      <body>
        <Analytics />
        <PageTurnProvider header={<Navigation />}>{children}</PageTurnProvider>
        <AppToaster />
        <SonnerToaster />
      </body>
    </html>
  );
}
