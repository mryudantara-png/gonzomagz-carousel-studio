import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './globals.css';
import { AppShell } from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: 'Gonzomagz — Carousel Studio',
  description:
    'Workspace editorial internal untuk perencanaan, naskah, dan produksi konten Gonzomagz.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#F7F8FA] font-sans text-[#111827]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
