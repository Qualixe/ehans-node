import { redirect } from 'next/navigation';

/** SEO is the Marketing page itself now (demo: SEO is the first tab). */
export default function SeoRedirect() {
  redirect('/admin/marketing');
}
