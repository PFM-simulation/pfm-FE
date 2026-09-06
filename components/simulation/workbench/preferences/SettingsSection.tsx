import { useId, type ReactNode } from 'react';

/** Sections stay open; headings and dividers establish the hierarchy. */
export function SettingsSection({ title, highlighted = false, children }: {
  title: string; highlighted?: boolean; children: ReactNode;
}) {
  const id = useId();
  return <section className="preferences-section" aria-labelledby={id} data-search-match={highlighted || undefined}>
    <h3 id={id}>{title}</h3>{children}
  </section>;
}
