import emailjs from '@emailjs/browser';

import { getRequiredPublicEnv } from './env';

const emailJsServiceId = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_SERVICE_ID',
  process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID,
);
const emailJsTemplateId = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_TEMPLATE_ID',
  process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID,
);
const emailJsPublicKey = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_PUBLIC_KEY',
  process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY,
);

export class ContactEmailClientError extends Error {
  readonly code = 'CONTACT_EMAIL_SEND_FAILED';

  constructor() {
    super('Contact email delivery failed.');
    this.name = 'ContactEmailClientError';
  }
}

/** External EmailJS SDK boundary for the public contact form. */
export async function sendContactEmail(form: HTMLFormElement): Promise<void> {
  try {
    await emailjs.sendForm(
      emailJsServiceId,
      emailJsTemplateId,
      form,
      emailJsPublicKey,
    );
  } catch {
    throw new ContactEmailClientError();
  }
}
