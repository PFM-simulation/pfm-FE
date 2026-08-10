'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { KeyRound, LockKeyhole, MailCheck, Server } from 'lucide-react';

import { useLanguage } from '@/components/providers/LanguageProvider';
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
import styles from './CmslCluster.module.css';

export interface CmslClusterSshSessionIdentity {
  email: string;
  sshUsername: string;
}

interface CmslClusterSshSessionDialogProps {
  defaultEmail: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: (identity: CmslClusterSshSessionIdentity) => void;
  getReturnFocusTarget: () => HTMLElement | null;
}

export function CmslClusterSshSessionDialog({
  defaultEmail,
  open,
  onOpenChange,
  onConnected,
  getReturnFocusTarget,
}: CmslClusterSshSessionDialogProps) {
  const { t } = useLanguage();
  const sshUsernameInputRef = useRef<HTMLInputElement | null>(null);
  const verificationCodeInputRef = useRef<HTMLInputElement | null>(null);
  const [sshUsername, setSshUsername] = useState('');
  const [sshPassword, setSshPassword] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  const [verificationCode, setVerificationCode] = useState('');
  const [isCodeSent, setIsCodeSent] = useState(false);

  useEffect(() => {
    if (!open) return;

    setEmail(defaultEmail);
  }, [defaultEmail, open]);

  const resetSensitiveFields = () => {
    setSshPassword('');
    setVerificationCode('');
    setIsCodeSent(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetSensitiveFields();
    onOpenChange(nextOpen);
  };

  const sendVerificationCodeMock = () => {
    if (!email.trim()) return;

    setIsCodeSent(true);
    requestAnimationFrame(() => verificationCodeInputRef.current?.focus());
  };

  const canConnect = sshUsername.trim().length > 0
    && sshPassword.length > 0
    && /^\S+@\S+\.\S+$/.test(email.trim())
    && isCodeSent
    && /^\d{6}$/.test(verificationCode);

  const connectSshMock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canConnect) return;

    onConnected({
      email: email.trim(),
      sshUsername: sshUsername.trim(),
    });
    resetSensitiveFields();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={styles.sshDialogContent}
        data-mock-contract="ssh-session"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          requestAnimationFrame(() => sshUsernameInputRef.current?.focus());
        }}
        onCloseAutoFocus={(event) => {
          const returnFocusTarget = getReturnFocusTarget();
          if (!returnFocusTarget?.isConnected) return;

          event.preventDefault();
          returnFocusTarget.focus();
        }}
      >
        <DialogHeader className={styles.sshDialogHeader}>
          <div className={styles.sshDialogIcon} aria-hidden="true">
            <Server />
          </div>
          <div>
            <DialogTitle>{t('cluster.sshDialog.title')}</DialogTitle>
            <DialogDescription>{t('cluster.sshDialog.description')}</DialogDescription>
          </div>
        </DialogHeader>

        <div className={styles.sshDialogNotice} role="note">
          <LockKeyhole aria-hidden="true" />
          <span>{t('cluster.sshDialog.mockNotice')}</span>
        </div>

        <form className={styles.sshDialogForm} onSubmit={connectSshMock}>
          <div className={styles.sshDialogField}>
            <Label htmlFor="cluster-ssh-username">{t('cluster.lab.sshAccount')}</Label>
            <div className={styles.sshDialogInputWrap}>
              <KeyRound aria-hidden="true" />
              <Input
                ref={sshUsernameInputRef}
                id="cluster-ssh-username"
                value={sshUsername}
                onChange={event => setSshUsername(event.target.value)}
                autoComplete="off"
                required
              />
            </div>
          </div>

          <div className={styles.sshDialogField}>
            <Label htmlFor="cluster-ssh-password">{t('cluster.lab.sshPassword')}</Label>
            <Input
              id="cluster-ssh-password"
              type="password"
              value={sshPassword}
              onChange={event => setSshPassword(event.target.value)}
              autoComplete="off"
              required
            />
          </div>

          <div className={styles.sshDialogField}>
            <Label htmlFor="cluster-ssh-email">{t('cluster.sshDialog.email')}</Label>
            <div className={styles.sshDialogInlineField}>
              <div className={styles.sshDialogInputWrap}>
                <MailCheck aria-hidden="true" />
                <Input
                  id="cluster-ssh-email"
                  type="email"
                  value={email}
                  onChange={event => {
                    setEmail(event.target.value);
                    setIsCodeSent(false);
                    setVerificationCode('');
                  }}
                  autoComplete="email"
                  required
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className={styles.secondaryButton}
                onClick={sendVerificationCodeMock}
                disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
              >
                {isCodeSent ? t('cluster.lab.resendCode') : t('cluster.lab.sendCode')}
              </Button>
            </div>
          </div>

          <div className={styles.sshDialogField}>
            <Label htmlFor="cluster-ssh-otp">{t('cluster.sshDialog.otp')}</Label>
            <Input
              ref={verificationCodeInputRef}
              id="cluster-ssh-otp"
              className={styles.sshDialogCodeInput}
              value={verificationCode}
              onChange={event => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              disabled={!isCodeSent}
              required
            />
            <p className={styles.sshDialogHint} aria-live="polite">
              {isCodeSent ? t('cluster.sshDialog.codeSent') : t('cluster.sshDialog.codeHint')}
            </p>
          </div>

          <DialogFooter className={styles.sshDialogFooter}>
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
              {t('cluster.sshDialog.later')}
            </Button>
            <Button type="submit" className={styles.primaryButton} disabled={!canConnect}>
              <Server aria-hidden="true" />
              {t('cluster.lab.connectSsh')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
