import { redirect } from 'next/navigation';

export default function AdminPostsRedirect() {
  redirect('/cmsl20043?tab=cms-posts');
}
