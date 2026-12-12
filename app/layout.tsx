import type { Metadata, Viewport } from 'next';
import {
  Barlow_Condensed,
  IBM_Plex_Mono,
  Noto_Sans_Devanagari,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import './globals.css';
import { getSiteUrl } from '@/lib/site-url';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hindi',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#10141b' },
    { media: '(prefers-color-scheme: light)', color: '#10141b' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: 'Silicore Lab — 3D Digital Electronics Kit',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Silicore Lab',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  description:
    'Silicore Lab: Interactive 3D Vinytics DL-ADTKP Digital Electronics Trainer Kit simulator with draggable jumper wires, precision magnifier loupe, step-by-step Boolean truth tables, and Gemini Hindi voice lab tutor.',
  openGraph: {
    title: 'Silicore Lab — 3D Digital Electronics Kit',
    description:
      'Silicore Lab: Interactive 3D Vinytics DL-ADTKP Digital Electronics Trainer Kit simulator with draggable jumper wires, precision magnifier loupe, step-by-step Boolean truth tables, and Gemini Hindi voice lab tutor.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Silicore Lab — 3D Digital Electronics Kit',
    description:
      'Silicore Lab: Interactive 3D Vinytics DL-ADTKP Digital Electronics Trainer Kit simulator with draggable jumper wires, precision magnifier loupe, step-by-step Boolean truth tables, and Gemini Hindi voice lab tutor.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable} ${notoSansDevanagari.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0c0f13] text-[#eceff4] font-sans antialiased selection:bg-[#e85d24]/30 selection:text-white"
      >
        {children}
      </body>
    </html>
  );
}
