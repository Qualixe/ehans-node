import type { Metadata } from 'next';
import '@/styles/admin.tailwind.css';
// the Order Panel demo design: its fonts, its stylesheet (scoped to .ehd) and a few additions
import '@/styles/admin-fonts.css';
import '@/styles/admin-demo.css';
import '@/styles/admin-accounts.css';
import '@/styles/admin-additions.css';

export const metadata: Metadata = {
  title: { default: 'Dashboard · Ehans Mart Admin', template: '%s · Ehans Mart Admin' },
  robots: { index: false, follow: false },
};

/**
 * Before first paint: restore the saved theme and sidebar state. Like the demo, the sidebar
 * starts as an icon rail on screens under 1440px until the admin chooses otherwise.
 */
const RESTORE_UI = `try{var r=document.documentElement,s=localStorage.getItem('admin.sidebar');if(s==='collapsed'||(s===null&&innerWidth<1440))r.classList.add('sidebar-collapsed');if(localStorage.getItem('admin.theme')==='dark')r.classList.add('dark');r.classList.add('h-full');document.body.classList.add('h-full')}catch(e){}`;

/** /admin: Tailwind admin styles (the storefront CSS is not loaded here). */
export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RESTORE_UI }} />
      {children}
    </>
  );
}
