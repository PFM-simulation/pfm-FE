import type { ReactNode } from 'react';

/** Shared label/control columns for fields, language and keyboard bindings. */
export function SettingsRow({ id, label, description, highlighted = false, preferenceKey, children }: {
  id: string; label: string; description?: string; highlighted?: boolean; preferenceKey?: string; children: ReactNode;
}) {
  return <div className="preference-row" data-preference-key={preferenceKey} data-search-match={highlighted || undefined}>
    <div className="preference-label"><label htmlFor={id}>{label}</label>
      {description && <p id={`${id}-description`}>{description}</p>}
    </div>
    <div className="preference-control">{children}</div>
  </div>;
}
