import { useEffect, useId, useState, type ReactNode } from 'react';
import { useMobileWorkbenchPresentation } from '../useMobileWorkbenchPresentation';

/** Compact disclosures retain native keyboard/touch access without nested cards. */
export function SettingsSection({ title, highlighted = false, initiallyOpen = true, children }: {
  title: string; highlighted?: boolean; initiallyOpen?: boolean; children: ReactNode;
}) {
  const id = useId();
  const mobile = useMobileWorkbenchPresentation();
  const [open, setOpen] = useState(true);
  useEffect(() => { setOpen(mobile ? initiallyOpen : true); }, [initiallyOpen, mobile]);
  return <details className="preferences-section" aria-labelledby={id} data-search-match={highlighted || undefined}
    open={open || highlighted} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><h3 id={id}>{title}</h3></summary><div>{children}</div>
  </details>;
}
