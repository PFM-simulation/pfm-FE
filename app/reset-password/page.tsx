import { redirect } from 'next/navigation';

export default function ResetPasswordRedirect() {
  redirect('/pfm_chat/login');
}
