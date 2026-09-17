"use client";
import React from 'react';

// ReactBits Components
import GradientText from '@/components/reactbits/GradientText';
import InfiniteMenu from '@/components/reactbits/InfiniteMenu';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { resolveIntroductionResearchLink } from '@/lib/introductionResearchLinks';
import { getCmsMediaUrl } from '@/lib/cmsUtils';
import styles from './Section3_ResearchAreas/Section3_ResearchAreas.module.css';

interface Section3Props {
  content: unknown;
  loading: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null
);

const getText = (value: unknown, fallback = ''): string => (
  typeof value === 'string' ? value : fallback
);

const getLocalizedText = (value: unknown, language: string): string => {
  if (typeof value === 'string') {
    return value;
  }

  if (!isRecord(value)) {
    return '';
  }

  return getText(value[language], getText(value.ko));
};

export function Section3_ResearchAreas({ content, loading }: Section3Props) {
  const { language } = useLanguage();
  const prefersReducedMotion = usePrefersReducedMotion();

  const contentRecord = isRecord(content) ? content : {};
  const rawItems = Array.isArray(contentRecord.items) ? contentRecord.items : [];

  const researchItems = rawItems.filter(isRecord).map((item) => ({
    title: getLocalizedText(item.title, language),
    description: getLocalizedText(item.description, language),
    image: getCmsMediaUrl(item, 'imageUrl', 'image_asset_id') || 'https://placehold.co/600x400/18181b/FFF?text=No+Image',
    link: resolveIntroductionResearchLink(getText(item.link, getText(item.url))),
  }));

  const menuItems = researchItems.map((item) => {

    return {
      // ✅ [수정] 스크롤바 및 높이 제한 로직 변경
      description: (
        <div
          className={`
            block text-xs sm:text-sm md:text-base leading-relaxed text-gray-400
            max-w-[95%] mx-auto

            /* 📱 모바일: 120px 넘으면 스크롤 발생 */
            max-h-[200px]
            overflow-y-auto

            /* 💻 PC (md 이상): 높이 제한 해제 (전체 텍스트 표시) & 스크롤 숨김 */
            md:max-h-none
            md:overflow-visible

            pr-2 /* 스크롤바와 텍스트 간격 */
            ${styles.description}
          `}
        >
          {item.description}
        </div>
      ),
      image: item.image,
      link: item.link,
      title: item.title,
    };
  });

  const getSafeLink = (url: string) => {
    if (!url || url === '#') return null;
    if (url.startsWith('/') || url.startsWith('http://') || url.startsWith('https://')) return url;
    return `https://${url}`;
  };

  return (
    <section className="relative py-32 bg-zinc-950 min-h-screen flex flex-col justify-center">
      <div className="container mx-auto px-6 md:px-12 h-full flex flex-col">

        {/* --- 헤더 영역 --- */}
        <div className="flex justify-between items-end mb-16 border-b border-white/10 pb-8">
          <div>
            <h2 className="text-4xl md:text-6xl font-bold">
              <GradientText
                colors={["#40ffaa", "#4079ff", "#40ffaa", "#4079ff", "#40ffaa"]}
                animationSpeed={5}
                showBorder={false}
              >
                {getText(contentRecord.title, "Research Areas")}
              </GradientText>
            </h2>
          </div>

          <div className="text-sm text-gray-500 font-medium hidden md:block text-right">
            {loading ? (
                <span className="animate-pulse text-cyan-500 motion-reduce:animate-none">Syncing Data...</span>
            ) : (
                <span>SCROLL TO EXPLORE<br/>{researchItems.length} MAJOR FIELDS</span>
            )}
          </div>
        </div>

        {/* --- 무한 메뉴 영역 --- */}
        <div
          className={`w-full bg-zinc-900/20 rounded-2xl border border-white/5 overflow-hidden ${styles.menuFrame}`}
          aria-hidden={menuItems.length > 0 ? true : undefined}
        >
           {menuItems.length > 0 && !prefersReducedMotion ? (
             <InfiniteMenu items={menuItems} />
           ) : menuItems.length === 0 ? (
             <div className="w-full h-full flex items-center justify-center text-gray-500">
               No Research Items Found
             </div>
           ) : (
             <div className="flex h-full items-center justify-center px-6 text-center text-sm text-gray-400">
               Interactive rotation is paused to respect your reduced-motion setting.
             </div>
           )}
        </div>

        {researchItems.length > 0 && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-black/30 p-5 md:p-8">
            <h3 className="mb-5 text-sm font-semibold uppercase tracking-[0.16em] text-cyan-400">
              Research area directory
            </h3>
            <ul className="grid list-none gap-3 p-0 sm:grid-cols-2" aria-label="Research areas">
              {researchItems.map((item, index) => {
                const safeLink = getSafeLink(item.link);

                return (
                  <li
                    key={`${item.title}-${index}`}
                    className="rounded-xl border border-white/10 bg-zinc-900/70 p-4 text-left"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-cyan-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <h4 className="font-semibold text-white">{item.title || `Research area ${index + 1}`}</h4>
                        {item.description && (
                          <p className="mt-2 text-sm leading-relaxed text-gray-400">{item.description}</p>
                        )}
                        {safeLink && (
                          <a
                            href={safeLink}
                            target={safeLink.startsWith('/') ? undefined : '_blank'}
                            rel={safeLink.startsWith('/') ? undefined : 'noopener noreferrer'}
                            className="mt-3 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-cyan-300 underline-offset-4 hover:text-cyan-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                          >
                            Learn more about {item.title || `research area ${index + 1}`}
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

      </div>
    </section>
  );
}
