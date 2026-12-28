import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { DEFAULT_LOCALE } from '@housekeeping/shared';
import './globals.css';
import './light-theme.css';
import { Providers } from './providers';
import { THEME_SCRIPT } from '@/lib/theme';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Prize by Radisson Bern · Housekeeping',
  description: 'Hotel housekeeping operations',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      { url: '/icons/icon-152.png', sizes: '152x152', type: 'image/png' },
      { url: '/icons/icon-167.png', sizes: '167x167', type: 'image/png' },
    ],
  },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Housekeeping' },
};

export const viewport: Viewport = {
  themeColor: '#1A2332',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  // Shrink the layout with the soft keyboard where supported (Android Chrome).
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script below may set data-theme before React takes over.
    <html lang={DEFAULT_LOCALE} className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
