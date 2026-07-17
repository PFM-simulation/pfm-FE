import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ContactPage } from './ContactPage';

const { sendForm } = vi.hoisted(() => ({ sendForm: vi.fn() }));

vi.mock('@emailjs/browser', () => ({
  default: { sendForm },
}));

vi.mock('@/lib/env', () => ({
  getRequiredPublicEnv: (_name: string, value: string | undefined) => value ?? 'test-value',
}));

vi.mock('@/components/public-site/ScrollAnimation', () => ({
  ScrollAnimation: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    language: 'en',
    t: (key: string) => ({
      'contact.header.title': 'Contact',
      'contact.header.desc': 'Get in touch',
      'contact.info.title': 'Contact information',
      'contact.info.location': 'Location',
      'contact.addr.dept': 'Department',
      'contact.addr.building': 'Building',
      'contact.addr.street': 'Street',
      'contact.info.pi': 'Principal investigator',
      'contact.info.phone': 'Phone',
      'contact.map.title': 'Location map',
      'contact.form.title': 'Send an inquiry',
      'contact.form.desc': 'Tell us about your inquiry.',
      'contact.form.name': 'Name',
      'contact.form.email': 'Email',
      'contact.form.subject': 'Subject',
      'contact.form.message': 'Message',
      'contact.form.send': 'Send message',
      'contact.form.sending': 'Sending',
      'contact.success': 'Message sent',
      'contact.fail': 'Message failed',
    }[key] ?? key),
  }),
}));

describe('ContactPage accessibility', () => {
  beforeEach(() => {
    sendForm.mockReset();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
  });

  it('provides persistent labels, autofill metadata, a map title, and coarse targets', () => {
    render(<ContactPage />);

    const name = screen.getByRole('textbox', { name: 'Name' });
    const email = screen.getByRole('textbox', { name: 'Email' });

    expect(name).toHaveAttribute('name', 'from_name');
    expect(name).toHaveAttribute('autocomplete', 'name');
    expect(name).toHaveClass('min-h-11');
    expect(email).toHaveAttribute('name', 'from_email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByTitle('Location map — Kookmin University CMSL')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send message' })).toHaveClass('min-h-11');
  });

  it('announces validation errors, links them to fields, and focuses the first error', async () => {
    const user = userEvent.setup();
    render(<ContactPage />);

    await user.click(screen.getByRole('button', { name: 'Send message' }));

    const name = screen.getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAttribute('aria-describedby', 'contact-name-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Review the highlighted fields');
    expect(screen.getAllByText('This field is required.')).toHaveLength(4);
    expect(sendForm).not.toHaveBeenCalled();
  });
});
