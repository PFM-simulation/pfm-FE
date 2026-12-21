'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react';
import { Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const MAX_SESSION_TITLE_LENGTH = 200;

interface CreateChatSessionDialogProps {
  open: boolean;
  creating: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onCreate: (title: string, publishExperiment: boolean) => void | Promise<void>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

export function CreateChatSessionDialog({
  open,
  creating,
  error,
  onOpenChange,
  onCreate,
  onCloseAutoFocus,
}: CreateChatSessionDialogProps) {
  const { t } = useOptionalLanguage();
  const titleId = useId();
  const titleInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const [title, setTitle] = useState('');
  const [publishExperiment, setPublishExperiment] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setPublishExperiment(true);
    setValidationError(null);
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating || submittingRef.current) return;
    const normalizedTitle = title.trim();

    if (!normalizedTitle) {
      setValidationError(t('simulation2.sessionCreate.required'));
      titleInputRef.current?.focus();
      return;
    }
    if (normalizedTitle.length > MAX_SESSION_TITLE_LENGTH) {
      setValidationError(t('simulation2.sessionCreate.tooLong'));
      titleInputRef.current?.focus();
      return;
    }

    setValidationError(null);
    submittingRef.current = true;
    try {
      await onCreate(normalizedTitle, publishExperiment);
    } finally {
      submittingRef.current = false;
    }
  };

  const displayedError = validationError || error;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!creating) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[460px] overflow-y-auto rounded-[var(--pfm-radius-panel,12px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleInputRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <form onSubmit={handleSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{t('simulation2.sessionCreate.title')}</DialogTitle>
            <DialogDescription>
              {t('simulation2.sessionCreate.description')}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor={titleId}>{t('simulation2.sessionCreate.titleLabel')}</Label>
            <Input
              ref={titleInputRef}
              id={titleId}
              value={title}
              maxLength={MAX_SESSION_TITLE_LENGTH}
              disabled={creating}
              aria-invalid={!!displayedError}
              aria-describedby={displayedError ? `${titleId}-error` : undefined}
              placeholder={t('simulation2.sessionCreate.titlePlaceholder')}
              onChange={(event) => {
                setTitle(event.target.value);
                if (validationError) setValidationError(null);
              }}
              className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
            />
          </div>

          <div className="grid gap-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
              <input type="checkbox" checked={publishExperiment} disabled={creating}
                onChange={event => setPublishExperiment(event.target.checked)}
                aria-describedby={`${titleId}-publish-description`}
                className="h-5 w-5 shrink-0 accent-[var(--pfm-primary,#07539a)]" />
              {t('simulation2.sessionCreate.publishExperiment')}
            </label>
            <p id={`${titleId}-publish-description`} className="text-sm text-muted-foreground">
              {t('simulation2.sessionCreate.publishDescription')}
            </p>
          </div>

          {displayedError && (
            <Alert
              id={`${titleId}-error`}
              variant="destructive"
              role="alert"
              className="py-2"
            >
              <AlertDescription>{displayedError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={creating}
              onClick={() => onOpenChange(false)}
              className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
            >
              {t('simulation2.sessionCreate.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={creating}
              className="min-h-11 bg-[var(--pfm-primary,#07539a)] text-white hover:bg-[var(--pfm-primary-strong,#053f75)]"
            >
              {creating && (
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              {creating
                ? t('simulation2.sessionCreate.submitting')
                : t('simulation2.sessionCreate.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
