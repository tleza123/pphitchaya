import type { Metadata } from 'next';

export const metadata: Metadata = {
  manifest: '/icons/attendance.webmanifest'
};

export default function AttendanceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
