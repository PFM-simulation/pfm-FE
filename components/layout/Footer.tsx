'use client';

import { CmsImage } from '@/components/cms/CmsImage';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ChevronRight } from 'lucide-react';
import styles from './Footer.module.css';

export function Footer() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const hideFooter = pathname === '/pfm_chat/login' || pathname === '/simulation2' || pathname.startsWith('/lab-meeting/preview/');

  if (hideFooter) return null;

  return (
    <footer className={`${styles.footer} mt-16 border-t bg-muted/50`} data-site-footer="true">
      <div className={`${styles.container} container px-4 py-6 sm:px-8`}>
        <div className={`${styles.content} flex flex-col md:flex-row gap-8 text-center md:text-left`}>
          <div className={`${styles.brand} flex flex-col items-center md:items-start md:flex-1`}>
            <div className={`${styles.brandIntro} mb-4`}>
              <h3 className="text-lg font-semibold text-primary mb-2">CMSL</h3>
              <p className={`${styles.brandDescription} text-sm text-muted-foreground leading-relaxed`}>
                <span>{t('footer.lab')}</span><br />
                <span>{t('footer.dept')}</span><br />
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
          </div>
          <div className={`${styles.linksSection} md:flex-1`}>
            <h3 className="text-lg font-semibold text-primary mb-4">{t('footer.links')}</h3>
            <div className={`${styles.quickLinks} text-sm`}>
              <Link href="/research/pfm" className="block w-full text-muted-foreground hover:text-primary md:text-left">
                {t('footer.links.research')}
                <ChevronRight className={styles.linkIcon} aria-hidden="true" />
              </Link>
              <Link href="/publications" className="block w-full text-muted-foreground hover:text-primary md:text-left">
                {t('footer.links.pubs')}
                <ChevronRight className={styles.linkIcon} aria-hidden="true" />
              </Link>
              <Link href="/people/members" className="block w-full text-muted-foreground hover:text-primary md:text-left">
                {t('footer.links.members')}
                <ChevronRight className={styles.linkIcon} aria-hidden="true" />
              </Link>
              <Link href="/contact" className="block w-full text-muted-foreground hover:text-primary md:text-left">
                {t('footer.links.contact')}
                <ChevronRight className={styles.linkIcon} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className={`${styles.contactSection} md:flex-1`}>
            <h3 className="text-lg font-semibold text-primary mb-4">{t('footer.contact')}</h3>
            <div className={`${styles.contactDetails} text-sm text-muted-foreground`}>
              <p>Prof. Cha Pil-Ryung</p>
              <p>cprdream@kookmin.ac.kr</p>
              <p>+82-2-910-4656</p>
            </div>
          </div>
        </div>
        <div className={`${styles.legal} border-t mt-8 pt-8 text-center text-xs sm:text-sm text-muted-foreground`}>
          <p className="mb-2">{t('footer.address')}</p>
          <p>{t('footer.rights')}</p>
        </div>
      </div>
    </footer>
  );
}
