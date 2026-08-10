'use client';

import Image from 'next/image';
import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import styles from './CmslCluster.module.css';

export function CmslClusterLoginPage() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);

  return (
    <main className={styles.loginPage}>
      <form
        className={styles.loginCard}
        onSubmit={(event) => {
          event.preventDefault();
          setError(t('cluster.login.integrationUnavailable'));
        }}
      >
        <div className={styles.loginBrand}>
          <Image src="/cmsl_logo.svg" alt="CMSL Logo" width={72} height={34} priority />
          <div>
            <h1>{t('cluster.login.title')}</h1>
            <p>{t('cluster.login.subtitle')}</p>
          </div>
        </div>
        <div className={styles.loginForm}>
          <div className={styles.field}>
            <Label htmlFor="cluster-username" className={styles.fieldLabel}>{t('cluster.login.username')}</Label>
            <Input id="cluster-username" className={styles.loginInput} autoComplete="username" autoFocus required />
          </div>
          <div className={styles.field}>
            <Label htmlFor="cluster-password" className={styles.fieldLabel}>{t('cluster.login.password')}</Label>
            <Input id="cluster-password" className={styles.loginInput} type="password" autoComplete="current-password" required />
          </div>
          <div className={styles.field}>
            <Label htmlFor="cluster-authenticator-code" className={styles.fieldLabel}>{t('cluster.login.authenticatorCode')}</Label>
            <Input id="cluster-authenticator-code" className={`${styles.loginInput} ${styles.codeInput}`} inputMode="numeric" pattern="[0-9]*" maxLength={6} autoComplete="one-time-code" required />
          </div>
          <Button type="submit" className={styles.loginSubmit}>{t('cluster.login.submit')}</Button>
          {error ? <div className={styles.loginError} role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div> : null}
          <p className={styles.loginFootnote}>{t('cluster.login.note')}</p>
        </div>
      </form>
    </main>
  );
}
