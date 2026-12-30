import { redirect } from 'next/navigation';

/** The admin area lands on Members; the layout hides tabs the user cannot use. */
export default function AdminIndexPage() {
  redirect('/administration/members');
}
