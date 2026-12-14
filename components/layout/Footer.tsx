'use client';

import { CmsImage } from '@/components/cms/CmsImage';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import styles from './Footer.module.css';

export function Footer() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const hideFooter = pathname === '/pfm_chat/login' || pathname === '/simulation2' || pathname.startsWith('/lab-meeting/preview/');

  if (hideFooter) return null;

  return (
    <footer className={`${styles.footer} mt-16 border-t bg-white`} data-site-footer="true">
      <div className={`${styles.container} container px-4 py-10 sm:px-8`}>
        {/* Lab, university, contact, address and copyright form one column, top to bottom. */}
        <div className={styles.content}>
          <div className={styles.brand}>
            <Link href="/" className={styles.brandLogo} aria-label="CMSL">
              <CmsImage
                src="/images/logo1-removebg.png"
                alt="CMSL"
                width={2400}
                height={1350}
                sizes="96px"
                className="h-12 w-auto"
              />
            </Link>
            <p className={`${styles.brandDescription} text-sm text-muted-foreground leading-relaxed`}>
              <span>{t('footer.lab')}</span>
              <span>{t('footer.dept')}</span>
              <span data-empty={!t('footer.univ').trim()}>{t('footer.univ')}</span>
            </p>
          </div>
          <a className={styles.universityLogo} href="https://www.kookmin.ac.kr/" target="_blank" rel="noopener noreferrer">
            <CmsImage
              src="/images/kmu-logo-removebg.png"
              alt="Kookmin University Logo"
              width={694}
              height={241}
              sizes="(min-width: 640px) 192px, 160px"
              className="h-auto w-40 sm:w-48"
            />
          </a>
          <address className={`${styles.contactDetails} not-italic text-sm text-muted-foreground`}>
            <p>Prof. Cha Pil-Ryung</p>
            <p>cprdream@kookmin.ac.kr</p>
            <p>+82-2-910-4656</p>
          </address>
          <div className={`${styles.legal} text-xs sm:text-sm text-muted-foreground`}>
            <p className="mb-2">{t('footer.address')}</p>
            <p>{t('footer.rights')}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
