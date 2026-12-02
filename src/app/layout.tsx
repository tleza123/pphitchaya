import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/features/auth/AuthContext';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'เช็กชื่อพนักงานและบันทึกงานรถสิบล้อ',
  description: 'เช็กชื่อพนักงาน สรุปค่าจ้าง และบันทึกงานรถสิบล้อ',
  icons: {
    icon: { url: '/icons/attendance-192.png', sizes: '192x192', type: 'image/png' },
    apple: { url: '/icons/attendance-180.png', sizes: '180x180', type: 'image/png' }
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th">
      <head>
        <link rel="preload" href="/fonts/Sarabun-Regular-Thai.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/Sarabun-Bold-Thai.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
