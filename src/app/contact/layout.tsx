import type { Metadata } from 'next';

// The page is drawn in the browser, so its title is set here.
export const metadata: Metadata = { title: 'Contact' };

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
