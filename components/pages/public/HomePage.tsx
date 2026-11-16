'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { ResearchHighlightsSlider } from '@/components/public-site/ResearchHighlightsSlider';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import { MotionCmsImage } from '@/components/cms/MotionCmsImage';
import { HomePublicationPopup } from '@/components/pages/public/HomePublicationPopup';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { resolvePublicResearchLink } from '@/lib/publicResearchLinks';
import { readHomeCapabilities } from '@/lib/homeCapabilities';
import { useCmsPageContentQuery, useCmsRecordsQuery } from '@/hooks/useCmsQueries';
import {
  getCmsHtmlText,
  getCmsMediaUrl,
  getLocalizedField,
  isCmsRecord,
  type LocalizedCmsRecord,
} from '@/lib/cmsUtils';

const HOME_HERO_VIDEO_SRC = '/videos/bg1-optimized.mp4';
const HOME_HERO_POSTER_SRC = '/images/bg1-poster.webp';

type ResearchHighlight = React.ComponentProps<typeof ResearchHighlightsSlider>['highlights'][number];

type HomeHero = LocalizedCmsRecord;

interface HomeTopic extends LocalizedCmsRecord {
  path: string;
  bgImage?: string;
  bgImage_asset_id?: number | string | null;
  title: string;
}

interface HomeAchievement {
  id: number;
  title: string;
  created_at: string;
  image_url?: string | null;
  image_asset_id?: number | string | null;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
  authors?: string | null;
  abstract?: string | null;
  description?: string | null;
}

interface HomeNewsItem extends LocalizedCmsRecord {
  id: number;
  created_at: string;
  title: string;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
  content?: string | null;
  type: 'notice' | 'gallery';
}

interface HomePageContent {
  hero?: HomeHero;
  capabilities?: unknown;
  research_topics?: HomeTopic[];
  research_highlights?: ResearchHighlight[];
  video_src?: string;
}

function readHomeNewsItem(item: unknown, type: HomeNewsItem['type']): HomeNewsItem | null {
  if (!isCmsRecord(item)) {
    return null;
  }

  const rawId = item.id;
  const id = typeof rawId === 'number'
    ? rawId
    : typeof rawId === 'string'
      ? Number(rawId)
      : NaN;
  const createdAt = typeof item.created_at === 'string' ? item.created_at : '';
  const title = typeof item.title === 'string' ? item.title : '';

  if (!Number.isFinite(id) || !createdAt || !title) {
    return null;
  }

  return {
    ...item,
    id,
    created_at: createdAt,
    title,
    thumbnail_url: typeof item.thumbnail_url === 'string' ? item.thumbnail_url : null,
    thumbnail_asset_id: typeof item.thumbnail_asset_id === 'number' || typeof item.thumbnail_asset_id === 'string'
      ? item.thumbnail_asset_id
      : null,
    content: typeof item.content === 'string' ? item.content : null,
    type,
  };
}

function getHomeAchievementImageUrl(item: HomeAchievement): string {
  return (
    getCmsMediaUrl(item, 'image_url', 'image_asset_id') ||
    getCmsMediaUrl(item, 'thumbnail_url', 'thumbnail_asset_id') ||
    '/images/logo.png'
  );
}

function getHomeNewsThumbnailUrl(item: HomeNewsItem): string {
  return getCmsMediaUrl(item, 'thumbnail_url', 'thumbnail_asset_id') || '/images/logo.png';
}

function getHomeSectionImageUrl(item: object): string {
  return getCmsMediaUrl(item, 'bgImage', 'bgImage_asset_id') || '/images/logo.png';
}

function stripHtmlAndTruncate(html: string, length: number): string {
  return getCmsHtmlText(html).substring(0, length);
}

export function HomePage() {
  const { t, language } = useLanguage(); // language 상태 가져오기
  const prefersReducedMotion = usePrefersReducedMotion();
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const capabilityTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pageQuery = useCmsPageContentQuery<HomePageContent>('home');
  const publicationsQuery = useCmsRecordsQuery<HomeAchievement>('publications', { page: 1, size: 4 });
  const projectsQuery = useCmsRecordsQuery<HomeAchievement>('projects', { page: 1, size: 4 });
  const noticesQuery = useCmsRecordsQuery<LocalizedCmsRecord>('notices', { page: 1, size: 4 });
  const galleryQuery = useCmsRecordsQuery<LocalizedCmsRecord>('gallery', { page: 1, size: 4 });
  const pageContent = pageQuery.data ?? null;
  const loading = pageQuery.isLoading
    || publicationsQuery.isLoading
    || projectsQuery.isLoading
    || noticesQuery.isLoading
    || galleryQuery.isLoading;
  const loadFailed = !!(
    pageQuery.error
    || publicationsQuery.error
    || projectsQuery.error
    || noticesQuery.error
    || galleryQuery.error
  );
  const achievements = useMemo(() => [
    ...(publicationsQuery.data?.items ?? []),
    ...(projectsQuery.data?.items ?? []),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 4), [
    projectsQuery.data?.items,
    publicationsQuery.data?.items,
  ]);
  const latestNews = useMemo(() => {
    const noticeItems = (noticesQuery.data?.items ?? [])
      .filter((item) => item.is_pinned !== true)
      .map((item) => readHomeNewsItem(item, 'notice'))
      .filter((item): item is HomeNewsItem => item !== null);
    const galleryItems = (galleryQuery.data?.items ?? [])
      .map((item) => readHomeNewsItem(item, 'gallery'))
      .filter((item): item is HomeNewsItem => item !== null);
    return [...noticeItems, ...galleryItems]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [galleryQuery.data?.items, noticesQuery.data?.items]);
  const capabilities = useMemo(() => readHomeCapabilities(pageContent?.capabilities), [pageContent?.capabilities]);
  const [selectedCapabilityId, setSelectedCapabilityId] = useState<string | null>(null);

  // 🌍 언어 선택 헬퍼 함수 (JSON 데이터용)
  const getContent = (data: LocalizedCmsRecord | null | undefined, field: string) =>
    getLocalizedField(data, field, language);

  const selectedCapability = capabilities.find((capability) => capability.viewId === selectedCapabilityId);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    if (prefersReducedMotion) {
      video.pause();
      video.currentTime = 0;
      return;
    }

    void video.play().catch(() => undefined);
  }, [prefersReducedMotion]);

  const closeCapabilityDetails = () => {
    setSelectedCapabilityId(null);
    window.requestAnimationFrame(() => capabilityTriggerRef.current?.focus());
  };

  if (loading) {
    return <div className="text-center p-20">{t('common.loading')}</div>;
  }

  if (loadFailed || !pageContent) {
    return (
      <div className="flex flex-col items-center gap-4 p-20 text-center" role="alert">
        <p>홈 콘텐츠를 불러오지 못했습니다.</p>
        <Button type="button" onClick={() => void Promise.all([
          pageQuery.refetch(),
          publicationsQuery.refetch(),
          projectsQuery.refetch(),
          noticesQuery.refetch(),
          galleryQuery.refetch(),
        ])}>
          다시 시도
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <HomePublicationPopup />

      {/* Hero Section */}
      <section className="relative h-screen supports-[height:100dvh]:h-[100dvh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0 select-none">
          <video
            ref={heroVideoRef}
            src={HOME_HERO_VIDEO_SRC}
            poster={HOME_HERO_POSTER_SRC}
            className="absolute inset-0 w-full h-full object-cover z-0"
            autoPlay={!prefersReducedMotion}
            loop={!prefersReducedMotion}
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
          />
          {/* Softer overlay for better text readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12 text-center text-white">
          <ScrollAnimation>
            <div className="space-y-8 py-10 [@media(max-height:500px)_and_(orientation:landscape)]:space-y-3 [@media(max-height:500px)_and_(orientation:landscape)]:py-4">
              {/* 🌍 getContent 적용 */}
              <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold leading-tight tracking-tight text-center whitespace-pre-line drop-shadow-xl [@media(max-height:500px)_and_(orientation:landscape)]:text-3xl">
                {getContent(pageContent.hero, 'title')}
              </h1>
              <p className="text-xl md:text-2xl lg:text-3xl font-light opacity-90 leading-relaxed max-w-4xl mx-auto whitespace-pre-line drop-shadow-md [@media(max-height:500px)_and_(orientation:landscape)]:max-w-2xl [@media(max-height:500px)_and_(orientation:landscape)]:text-sm [@media(max-height:500px)_and_(orientation:landscape)]:leading-snug">
                {getContent(pageContent.hero, 'subtitle')}
              </p>
              <div className="pt-10 flex flex-col sm:flex-row items-center justify-center gap-4 [@media(max-height:500px)_and_(orientation:landscape)]:pt-2 [@media(max-height:500px)_and_(orientation:landscape)]:gap-3">
                <Link
                  href="/contact"
                  className="min-h-11 px-10 py-3 bg-white text-black text-lg font-semibold rounded-full hover:bg-gray-100 transition-all duration-300 shadow-lg hover:shadow-xl hover:-translate-y-1 active:scale-95 [@media(max-height:500px)_and_(orientation:landscape)]:px-6 [@media(max-height:500px)_and_(orientation:landscape)]:py-2 [@media(max-height:500px)_and_(orientation:landscape)]:text-base"
                >
                  {getContent(pageContent.hero, 'recruitment_text')}
                </Link>
                <button
                  type="button"
                  onClick={() => window.scrollTo({
                    top: window.innerHeight,
                    behavior: prefersReducedMotion ? 'auto' : 'smooth',
                  })}
                  className="min-h-11 px-10 py-3 bg-white/10 backdrop-blur-md text-white border border-white/20 text-lg font-medium rounded-full hover:bg-white/20 transition-all duration-300 [@media(max-height:500px)_and_(orientation:landscape)]:px-6 [@media(max-height:500px)_and_(orientation:landscape)]:py-2 [@media(max-height:500px)_and_(orientation:landscape)]:text-base"
                >
                  Explore More
                </button>
              </div>
            </div>
          </ScrollAnimation>
        </div>
      </section>

      {/* Section 1: Core Capabilities */}
      <div className="w-full py-24 lg:py-32 bg-background">
        <div className="container">
          <ScrollAnimation>
            <section className="space-y-16">
              <div className="text-center space-y-4">
                <h2 className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight">Core Capabilities</h2>
                <p className="text-muted-foreground text-xl max-w-2xl mx-auto">
                  We combine advanced simulation with data-driven approaches to solve complex materials challenges.
                </p>
              </div>

              <div className="relative" onPointerLeave={(event) => {
                if (event.pointerType === 'mouse') setSelectedCapabilityId(null);
              }}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 min-h-[32rem]">
                  {capabilities.map((cap) => (
                    <motion.button
                      key={cap.viewId}
                      type="button"
                      aria-label={getContent(cap, 'title')}
                      aria-expanded={selectedCapabilityId === cap.viewId}
                      aria-controls={`capability-detail-${cap.viewId}`}
                      layoutId={prefersReducedMotion ? undefined : `capability-card-${cap.viewId}`}
                      tabIndex={selectedCapabilityId === null ? 0 : -1}
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setSelectedCapabilityId(cap.viewId);
                      }}
                      onClick={(event) => {
                        capabilityTriggerRef.current = event.currentTarget;
                        setSelectedCapabilityId(cap.viewId);
                      }}
                      className="group relative h-full overflow-hidden rounded-2xl border border-border/50 bg-card text-left elegant-shadow smooth-transition hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                    >
                      <MotionCmsImage
                        layoutId={prefersReducedMotion ? undefined : `capability-img-${cap.viewId}`}
                        src={getHomeSectionImageUrl(cap)}
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                        alt={cap.title}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover grayscale group-hover:grayscale-0 smooth-transition scale-100 group-hover:scale-110"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-80 group-hover:opacity-60 smooth-transition" />

                      <motion.div layout={prefersReducedMotion ? false : 'position'} className="relative z-10 flex flex-col items-center justify-end h-full p-8 pb-12 text-center">
                        <div className="w-12 h-1 bg-primary mb-6 rounded-full opacity-0 group-hover:opacity-100 smooth-transition" />
                        {/* 🌍 getContent 적용 */}
                        <h3 className={`font-bold text-white text-2xl smooth-transition ${selectedCapabilityId !== null ? 'opacity-0' : 'opacity-100'}`}>
                          {getContent(cap, 'title')}
                        </h3>
                      </motion.div>
                    </motion.button>
                  ))}
                </div>
                <AnimatePresence initial={!prefersReducedMotion}>
                  {selectedCapability && (
                    <motion.div
                      key={selectedCapability.viewId}
                      id={`capability-detail-${selectedCapability.viewId}`}
                      aria-live="polite"
                      role="region"
                      aria-label={`${getContent(selectedCapability, 'title')} capability details`}
                      layoutId={prefersReducedMotion ? undefined : `capability-card-${selectedCapability.viewId}`}
                      className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden shadow-2xl bg-card z-20"
                    >
                      <MotionCmsImage
                        layoutId={prefersReducedMotion ? undefined : `capability-img-${selectedCapability.viewId}`}
                        src={getHomeSectionImageUrl(selectedCapability)}
                        sizes="(min-width: 1280px) 1200px, 100vw"
                        alt={selectedCapability.title}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
                      <button
                        type="button"
                        onClick={closeCapabilityDetails}
                        className="absolute right-4 top-4 z-30 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/30 bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                        aria-label={`Close ${getContent(selectedCapability, 'title')} capability details`}
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        className="relative z-10 p-8 md:p-16 text-white h-full flex flex-col justify-center items-start text-left max-w-4xl"
                      >
                        <span className="text-primary font-bold tracking-widest uppercase text-sm mb-4">Core Capability</span>
                        {/* 🌍 getContent 적용 */}
                        <h3 className="font-bold text-4xl md:text-5xl mb-6">{getContent(selectedCapability, 'title')}</h3>
                        <p className="text-lg md:text-xl leading-relaxed text-gray-200 whitespace-pre-line max-w-2xl">
                          {getContent(selectedCapability, 'description')}
                        </p>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </section>
          </ScrollAnimation>
        </div>
      </div>

      {/* Section 2: Research Topics */}
      <div className="w-full py-24 md:py-32 bg-gradient-to-b from-background to-muted/20">
        <div className="container">
          <ScrollAnimation delay={200}>
            <section className="space-y-16">
              <div className="text-center space-y-4">
                <h2 className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight">Research Topics</h2>
                <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                  Exploring the frontiers of materials science through computational innovation.
                </p>
              </div>

              <div className="grid md:grid-cols-3 gap-8">
                {(pageContent.research_topics || []).map((topic) => (
                  <Link
                    key={topic.title}
                    href={resolvePublicResearchLink(topic.path)}
                    className="group relative h-[28rem] overflow-hidden rounded-2xl bg-white elegant-shadow smooth-transition hover:shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                  >
                    <div className="absolute inset-0 z-0">
                      <CmsImage
                        src={getHomeSectionImageUrl(topic)}
                        alt={topic.title}
                        fill
                        className="object-cover smooth-transition duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90 smooth-transition group-hover:opacity-80"></div>
                    </div>

                    <div className="relative z-10 p-8 h-full flex flex-col justify-end text-white">
                      <div className="transform translate-y-4 group-hover:translate-y-0 smooth-transition">
                        {/* 🌍 getContent 적용 */}
                        <h3 className="text-2xl font-bold mb-4">{getContent(topic, 'title')}</h3>
                        <p className="text-base text-gray-200 opacity-0 group-hover:opacity-100 smooth-transition delay-100 line-clamp-3 leading-relaxed">
                          {getContent(topic, 'description')}
                        </p>
                        <div className="mt-6 flex items-center text-sm font-medium text-primary-foreground opacity-0 group-hover:opacity-100 smooth-transition delay-200">
                          Explore Topic <span className="ml-2">→</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </ScrollAnimation>
        </div>
      </div>

      {/* Section 3: Research Highlights */}
      <ScrollAnimation>
        <section className="w-full py-24 bg-muted/30 text-foreground relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent -z-10" />
          <div className="max-w-7xl mx-auto px-6 lg:px-12 xl:px-16">
            <h2 className="text-4xl md:text-5xl font-extrabold text-center text-primary mb-16 tracking-tight">Research Highlights</h2>
            {/* ⚠️ HighlightsSlider 내부도 수정이 필요할 수 있습니다. 우선 데이터는 그대로 전달 */}
            <ResearchHighlightsSlider highlights={pageContent.research_highlights || []} />
          </div>
        </section>
      </ScrollAnimation>

      {/* Achievements & News Section */}
      <div className="w-full py-24 md:py-32 bg-background">
        <div className="container space-y-32">
          {/* Recent Achievements */}
          <ScrollAnimation>
            <section>
              <div className="flex justify-between items-end mb-12 border-b pb-6 border-border max-md:flex-col max-md:items-start max-md:gap-4">
                <h2 className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight">Recent Achievements</h2>
                <Button asChild variant="ghost" className="text-primary hover:bg-primary/5 font-medium">
                  <Link href="/publications">View All Publications →</Link>
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                {achievements.map(item => (
                  <Link
                    key={`${item.id}-${item.title}`}
                    href="/publications"
                    className="group flex h-full flex-col rounded-xl transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                  >
                    <div className="relative overflow-hidden rounded-xl mb-5 aspect-[4/3] border border-border/50 shadow-sm bg-muted/20">
                      <CmsImage src={getHomeAchievementImageUrl(item)} alt={item.title} fill className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    </div>
                    <div className="flex flex-col flex-1">
                      <p className="text-xs font-bold text-primary tracking-wide mb-2 uppercase">{item.authors ? 'PUBLICATION' : 'PROJECT'} · {new Date(item.created_at).toLocaleDateString()}</p>
                      <h3 className="text-lg font-bold leading-tight group-hover:text-primary transition-colors line-clamp-2 mb-3 text-foreground/90">{item.title}</h3>
                      <p className="text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                        {stripHtmlAndTruncate(item.abstract || item.description, 100)}...
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </ScrollAnimation>

          {/* Latest News */}
          <ScrollAnimation>
            <section>
              <div className="flex justify-between items-end mb-12 border-b pb-6 border-border">
                <h2 className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight">Latest News</h2>
                <Button asChild variant="ghost" className="text-primary hover:bg-primary/5 font-medium">
                  <Link href="/board/news">View All News →</Link>
                </Button>
              </div>

              {latestNews.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                  {/* Main Featured News */}
                  <Link
                    href={latestNews[0].type === 'notice' ? `/board/news/${latestNews[0].id}` : `/board/gallery/${latestNews[0].id}`}
                    className="group relative h-[24rem] overflow-hidden rounded-2xl shadow-md transition-all duration-300 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none lg:h-auto"
                  >
                    <CmsImage
                      src={getHomeNewsThumbnailUrl(latestNews[0])}
                      alt={latestNews[0].title}
                      fill
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-8 text-white">
                      <p className="text-sm font-medium opacity-80 mb-2">{latestNews[0].type === 'notice' ? 'NOTICE' : 'GALLERY'} · {new Date(latestNews[0].created_at).toLocaleDateString()}</p>
                      <h3 className="text-2xl md:text-3xl font-bold leading-tight mb-4 group-hover:text-primary-foreground transition-colors">
                        {getContent(latestNews[0], 'title')}
                      </h3>
                      <p className="text-base md:text-lg opacity-90 line-clamp-2 max-w-xl">
                        {stripHtmlAndTruncate(getContent(latestNews[0], 'content'), 150)}
                      </p>
                    </div>
                  </Link>

                  {/* Side List */}
                  <div className="flex flex-col gap-6">
                    {latestNews.slice(1, 4).map(item => (
                      <Link
                        key={`${item.id}-${item.type}`}
                        href={item.type === 'notice' ? `/board/news/${item.id}` : `/board/gallery/${item.id}`}
                        className="group flex gap-6 rounded-xl border border-transparent bg-card p-4 transition-colors hover:border-border/50 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                      >
                        <div className="relative w-32 h-24 flex-shrink-0 overflow-hidden rounded-lg shadow-sm border border-border/10 order-first">
                          <CmsImage src={getHomeNewsThumbnailUrl(item)} alt={item.title} fill className="object-cover transition-transform duration-500 group-hover:scale-105" />
                        </div>
                        <div className="flex flex-col justify-center">
                          <p className="text-xs font-medium text-primary mb-1 uppercase tracking-wider">{item.type === 'notice' ? 'NOTICE' : 'GALLERY'} · {new Date(item.created_at).toLocaleDateString()}</p>
                          <h4 className="text-lg font-bold leading-snug group-hover:text-primary transition-colors mb-2 line-clamp-2 text-foreground/90">
                            {getContent(item, 'title')}
                          </h4>
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {stripHtmlAndTruncate(getContent(item, 'content'), 60)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </ScrollAnimation>
        </div>
      </div>

      {/* Section 5: Videos */}
      <div className="w-full py-24 bg-gradient-to-t from-muted/20 to-background">
        <ScrollAnimation>
          <section className="max-w-5xl mx-auto px-6 lg:px-12 xl:px-16">
            <h2 className="text-4xl md:text-5xl font-extrabold text-center text-primary mb-16 tracking-tight">Research Video</h2>
            <Card className="elegant-shadow smooth-transition hover:shadow-lg overflow-hidden">
              <div className="aspect-video">
                <iframe className="w-full h-full" src={pageContent.video_src} title="CMSL Laboratory Introduction Video" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen></iframe>
              </div>
            </Card>
          </section>
        </ScrollAnimation>
      </div>
    </div>
  );
}
