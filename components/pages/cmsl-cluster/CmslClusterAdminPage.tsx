'use client';

import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import styles from './CmslCluster.module.css';

export function CmslClusterAdminPage() {
  const { t } = useLanguage();

  return (
    <main className={styles.adminPage}>
      <div className={styles.adminContainer}>
        <header className={styles.adminHeader}>
          <h1>{t('cluster.admin.title')}</h1>
          <div className={styles.adminHeaderActions}>
            <Button asChild type="button" variant="outline" size="sm" className={styles.secondaryButton}><Link href="/cmsl-cluster">{t('cluster.admin.back')}</Link></Button>
            <Button type="button" variant="outline" size="sm" className={`${styles.secondaryButton} ${styles.logoutButton}`} disabled>{t('cluster.actions.logout')}</Button>
          </div>
        </header>

        <div className={styles.adminNotice} role="status"><AlertCircle aria-hidden="true" /><span>{t('cluster.admin.integrationUnavailable')}</span></div>

        <section className={styles.sectionCard}>
          <div className={styles.sectionHeader}><h2>{t('cluster.admin.users')}</h2></div>
          <div className={styles.adminTableHeader}><span>{t('cluster.admin.username')}</span><span>{t('cluster.admin.idleTimeout')}</span><span>{t('cluster.admin.actions')}</span></div>
          <div className={styles.adminTableRow}>
            <span className={styles.adminEmptyState}>{t('cluster.admin.noUserData')}</span>
            <span aria-hidden="true">—</span>
            <span aria-hidden="true">—</span>
          </div>
          <p className={styles.adminFootnote}>{t('cluster.admin.idleTimeoutNote')}</p>
        </section>

        <section className={styles.sectionCard}>
          <div className={styles.sectionHeader}><h2>{t('cluster.admin.addUser')}</h2></div>
          <form className={`${styles.sectionBody} ${styles.adminForm}`} onSubmit={event => event.preventDefault()}>
            <div className={styles.field}><Label htmlFor="cluster-admin-new-user" className={styles.fieldLabel}>{t('cluster.admin.username')}</Label><Input id="cluster-admin-new-user" className={styles.input} disabled /></div>
            <div className={styles.field}><Label htmlFor="cluster-admin-password" className={styles.fieldLabel}>{t('cluster.login.password')}</Label><Input id="cluster-admin-password" className={styles.input} type="password" disabled /></div>
            <div className={styles.field}><Label htmlFor="cluster-admin-password-confirm" className={styles.fieldLabel}>{t('cluster.admin.confirmPassword')}</Label><Input id="cluster-admin-password-confirm" className={styles.input} type="password" disabled /></div>
            <label className={styles.checkboxChip} htmlFor="cluster-admin-grant-admin"><Checkbox id="cluster-admin-grant-admin" disabled />{t('cluster.admin.grantAdmin')}</label>
            <Button type="submit" className={styles.primaryButton} disabled>{t('cluster.admin.createUser')}</Button>
          </form>
        </section>
      </div>
    </main>
  );
}
