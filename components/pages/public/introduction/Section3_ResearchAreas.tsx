"use client";
import React from 'react';

// ReactBits Components
import GradientText from '@/components/reactbits/GradientText';
import InfiniteMenu from '@/components/reactbits/InfiniteMenu';

<<<<<<< HEAD:components/pages/introduction/Section3_ResearchAreas.tsx
import { useLanguage } from '@/components/LanguageProvider';
import styles from '../public/introduction/Section3_ResearchAreas/Section3_ResearchAreas.module.css';
=======
import { useLanguage } from '@/components/providers/LanguageProvider';
>>>>>>> origin/dev:components/pages/public/introduction/Section3_ResearchAreas.tsx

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

  const contentRecord = isRecord(content) ? content : {};
  const rawItems = Array.isArray(contentRecord.items) ? contentRecord.items : [];

  const menuItems = rawItems.filter(isRecord).map((item) => {
    const descriptionText = getLocalizedText(item.description, language);

    return {
      title: getText(item.title),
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
          {descriptionText}
        </div>
      ),
      image: getText(item.imageUrl, "https://placehold.co/600x400/18181b/FFF?text=No+Image"),
      link: getText(item.link, getText(item.url))
    };
  });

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
                <span className="animate-pulse text-cyan-500">Syncing Data...</span>
            ) : (
                <span>SCROLL TO EXPLORE<br/>{rawItems.length} MAJOR FIELDS</span>
            )}
          </div>
        </div>

        {/* --- 무한 메뉴 영역 --- */}
        <div className={`w-full bg-zinc-900/20 rounded-2xl border border-white/5 overflow-hidden ${styles.menuFrame}`}>
           {menuItems.length > 0 ? (
             <InfiniteMenu items={menuItems} />
           ) : (
             <div className="w-full h-full flex items-center justify-center text-gray-500">
               No Research Items Found
             </div>
           )}
        </div>

      </div>
    </section>
  );
}
