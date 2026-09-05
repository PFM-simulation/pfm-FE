import type { ReactElement } from 'react';
import { Check, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';

export interface ParameterReviewButtonProps {
  disabled: boolean;
  inputName: string;
  isPending: boolean;
  label: string;
  pendingLabel: string;
  onConfirm: (inputName: string) => void | Promise<void>;
}

/** Sends the explicit user intent to confirm one server-identified AI parameter. */
export function ParameterReviewButton({
  disabled,
  inputName,
  isPending,
  label,
  pendingLabel,
  onConfirm,
}: ParameterReviewButtonProps): ReactElement {
  const accessibleLabel = `${isPending ? pendingLabel : label} (${inputName})`;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-8 w-8 shrink-0 border-2 border-[var(--pfm-primary,#07539a)] text-[var(--pfm-primary,#07539a)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
      disabled={disabled || isPending}
      title={accessibleLabel}
      aria-label={accessibleLabel}
      onClick={() => { void onConfirm(inputName); }}
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
      )}
    </Button>
  );
}
