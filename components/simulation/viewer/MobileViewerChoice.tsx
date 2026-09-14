'use client';

import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

interface MobileViewerChoiceProps {
  label: string;
  icon: ReactNode;
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  onValueChange: (value: string) => void;
  keepOpenValue?: string;
  children?: ReactNode;
}

/** Phone toolbar choices use a focus-managed dialog instead of a narrow dropdown. */
export function MobileViewerChoice({ label, icon, value, options, onValueChange, keepOpenValue, children }: MobileViewerChoiceProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" size="icon" variant="outline" aria-label={label} data-mobile-viewer-choice="true" className="shrink-0">
        {icon}
      </Button>
    </DialogTrigger>
    <DialogContent aria-describedby={undefined} className="!w-[calc(100vw-24px)] !max-w-md rounded-xl">
      <DialogHeader><DialogTitle className="pr-8">{label}</DialogTitle></DialogHeader>
      <div className="min-w-0 max-h-[60dvh] overflow-y-auto space-y-2">
        <div className="grid gap-2" role="group" aria-label={label}>
          {options.map(option => <Button key={option.value} type="button" variant={value === option.value ? 'secondary' : 'outline'}
            className="!h-auto !min-h-11 w-full justify-between !whitespace-normal text-left !p-3"
            disabled={option.disabled} aria-pressed={value === option.value} onClick={() => {
              onValueChange(option.value);
              if (option.value !== keepOpenValue) setOpen(false);
            }}>
            <span className="min-w-0 break-all">{option.label}</span>
            {value === option.value && <Check aria-hidden="true" className="shrink-0" />}
          </Button>)}
        </div>
        {children}
      </div>
    </DialogContent>
  </Dialog>;
}
