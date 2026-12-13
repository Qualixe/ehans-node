import { redirect } from 'next/navigation';

/** Contact form messages are in the Inbox now ("Contact form" tab). */
export default function MessagesPage() {
  redirect('/admin/inbox/website');
}
