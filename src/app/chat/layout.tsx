import type { Metadata } from 'next';

// The page is drawn in the browser, so its title is set here.
export const metadata: Metadata = { title: 'Chat' };

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return children;
}
