import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ระบบบันทึกงานรถสิบล้อ',
  description: 'บันทึกเที่ยววิ่ง สรุปค่าเที่ยว วางบิล และรายงานรถสิบล้อ',
  manifest: '/icons/truck.webmanifest',
  icons: {
    icon: { url: '/icons/truck-192.png', sizes: '192x192', type: 'image/png' },
    apple: { url: '/icons/truck-180.png', sizes: '180x180', type: 'image/png' }
  }
};

export default function TruckLayout({ children }: { children: React.ReactNode }) {
  return children;
}
