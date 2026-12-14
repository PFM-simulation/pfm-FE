'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { ResearchHighlightsSlider } from '@/components/public-site/ResearchHighlightsSlider';
import { motion, AnimatePresence } from 'framer-motion';
import { Pause, Play, X } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import { HomePublicationPopup } from '@/components/pages/public/HomePublicationPopup';
import { HomePublicationRotation } from '@/components/pages/public/HomePublicationRotation';
import { HOME_PUBLICATIONS } from '@/lib/homePublications';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { useSiteHeaderOverlay } from '@/components/layout/useSiteHeaderOverlay';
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

function getHomeNewsThumbnailUrl(item: HomeNewsItem): string {
  return getCmsMediaUrl(item, 'thumbnail_url', 'thumbnail_asset_id') || '/images/logo.png';
}

function getHomeSectionImageUrl(item: object): string {
  return getCmsMediaUrl(item, 'bgImage', 'bgImage_asset_id') || '/images/logo.png';
}

function stripHtmlAndTruncate(html: string, length: number): string {
  const text = getCmsHtmlText(html).trim();
  return text.length > length ? `${text.substring(0, length).trimEnd()}…` : text;
}

const SECTION_HEADING_CLASS = 'text-3xl md:text-4xl font-semibold tracking-tight text-foreground';
const SECTION_HEADER_CLASS = 'mb-10 flex items-baseline justify-between gap-4 border-b border-border pb-4 max-md:flex-col max-md:items-start max-md:gap-2';
const SECTION_LINK_CLASS = 'text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
const META_CLASS = 'text-xs text-muted-foreground';

function formatKind(kind: string): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

export function HomePage() {
  const { t, language } = useLanguage(); // language 상태 가져오기
  const prefersReducedMotion = usePrefersReducedMotion();
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const capabilityTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pageQuery = useCmsPageContentQuery<HomePageContent>('home');
  const noticesQuery = useCmsRecordsQuery<LocalizedCmsRecord>('notices', { page: 1, size: 4 });
  const galleryQuery = useCmsRecordsQuery<LocalizedCmsRecord>('gallery', { page: 1, size: 4 });
  const pageContent = pageQuery.data ?? null;
  const loading = pageQuery.isLoading
    || noticesQuery.isLoading
    || galleryQuery.isLoading;
  const loadFailed = !!(
    pageQuery.error
    || noticesQuery.error
    || galleryQuery.error
  );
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
  // Card edges (px from each side of the capability grid) where the detail panel starts to unfold.
  const [capabilityOrigin, setCapabilityOrigin] = useState({ top: 0, right: 0, bottom: 0, left: 0 });
  const capabilityAreaRef = useRef<HTMLDivElement | null>(null);
  const [isHeroVideoStopped, setIsHeroVideoStopped] = useState(false);

  // 🌍 언어 선택 헬퍼 함수 (JSON 데이터용)
  const getContent = (data: LocalizedCmsRecord | null | undefined, field: string) =>
    getLocalizedField(data, field, language);

  const selectedCapability = capabilities.find((capability) => capability.viewId === selectedCapabilityId);
  const heroReady = !loading && !loadFailed && !!pageContent;

  // The hero video runs under the fixed site header while it is on screen.
  useSiteHeaderOverlay(heroRef, !loadFailed);

  // The hero video is part of the page design, so it plays even with an OS reduced-motion setting.
  // Visitors can stop it with the button in the hero. It is rendered from the first paint (also while loading).
  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    if (isHeroVideoStopped) {
      video.pause();
      return;
    }

    video.muted = true;
    video.defaultMuted = true;
    void video.play().catch(() => undefined);
  }, [loadFailed, isHeroVideoStopped]);

  const openCapabilityDetails = (viewId: string, card: HTMLElement) => {
    const area = capabilityAreaRef.current?.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    if (area) {
      setCapabilityOrigin({
        top: Math.max(rect.top - area.top, 0),
        right: Math.max(area.right - rect.right, 0),
        bottom: Math.max(area.bottom - rect.bottom, 0),
        left: Math.max(rect.left - area.left, 0),
      });
    }
    setSelectedCapabilityId(viewId);
  };

  const closeCapabilityDetails = () => {
    setSelectedCapabilityId(null);
    window.requestAnimationFrame(() => capabilityTriggerRef.current?.focus());
  };

  // While loading, the dark video hero is already shown so the page does not flash from light to dark.
  if (loadFailed || (!loading && !pageContent)) {
    return (
      <div className="flex flex-col items-center gap-4 p-20 text-center" role="alert">
        <p>홈 콘텐츠를 불러오지 못했습니다.</p>
        <Button type="button" onClick={() => void Promise.all([
          pageQuery.refetch(),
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
      {heroReady && <HomePublicationPopup />}

      {/* Hero Section */}
      <section ref={heroRef} className="relative h-screen supports-[height:100dvh]:h-[100dvh] flex items-center justify-center overflow-hidden bg-black">
        <div className="absolute inset-0 z-0 select-none">
          <video
            ref={heroVideoRef}
            src={HOME_HERO_VIDEO_SRC}
            poster={HOME_HERO_POSTER_SRC}
            className="absolute inset-0 w-full h-full object-cover z-0"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
          />
          {/* Darkens the video so the header and hero text stay readable */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70" />
        </div>

        {/* A 3:4 split above and below places the title a little above the vertical center of the screen.
            If the subtitle and buttons need more room (short landscape screens), the lower row grows first. */}
        {!pageContent ? (
          <p role="status" className="relative z-10 text-sm text-white/70">{t('common.loading')}</p>
        ) : (
        <ScrollAnimation className="absolute inset-0 z-10">
          <div className="grid h-full grid-rows-[3fr_auto_4fr] px-6 text-center text-white lg:px-12">
            <div aria-hidden="true" />
            {/* 🌍 getContent 적용 */}
            <h1 className="mx-auto max-w-7xl text-4xl md:text-6xl lg:text-7xl font-semibold leading-tight tracking-tight text-center whitespace-pre-line [@media(max-height:500px)_and_(orientation:landscape)]:text-3xl">
              {getContent(pageContent.hero, 'title')}
            </h1>
            <div className="mx-auto w-full max-w-7xl space-y-8 self-start pt-8 [@media(max-height:500px)_and_(orientation:landscape)]:space-y-3 [@media(max-height:500px)_and_(orientation:landscape)]:pt-3">
              <p className="text-lg md:text-xl lg:text-2xl text-white/85 leading-relaxed max-w-3xl mx-auto whitespace-pre-line [@media(max-height:500px)_and_(orientation:landscape)]:max-w-2xl [@media(max-height:500px)_and_(orientation:landscape)]:text-sm [@media(max-height:500px)_and_(orientation:landscape)]:leading-snug">
                {getContent(pageContent.hero, 'subtitle')}
              </p>
              <div className="pt-10 flex flex-col sm:flex-row items-center justify-center gap-4 [@media(max-height:500px)_and_(orientation:landscape)]:pt-2 [@media(max-height:500px)_and_(orientation:landscape)]:gap-3">
                <Link
                  href="/contact"
                  className="min-h-11 px-7 py-3 bg-white text-black text-base font-semibold rounded-md hover:bg-gray-100 transition-colors [@media(max-height:500px)_and_(orientation:landscape)]:px-6 [@media(max-height:500px)_and_(orientation:landscape)]:py-2 [@media(max-height:500px)_and_(orientation:landscape)]:text-base"
                >
                  {getContent(pageContent.hero, 'recruitment_text')}
                </Link>
                <button
                  type="button"
                  onClick={() => window.scrollTo({
                    top: window.innerHeight,
                    behavior: prefersReducedMotion ? 'auto' : 'smooth',
                  })}
                  className="min-h-11 px-7 py-3 bg-transparent text-white border border-white/50 text-base font-medium rounded-md hover:bg-white/10 transition-colors [@media(max-height:500px)_and_(orientation:landscape)]:px-6 [@media(max-height:500px)_and_(orientation:landscape)]:py-2 [@media(max-height:500px)_and_(orientation:landscape)]:text-base"
                >
                  {t('home.btn.learn_more')}
                </button>
              </div>
            </div>
          </div>
        </ScrollAnimation>
        )}

        <button
          type="button"
          onClick={() => setIsHeroVideoStopped((stopped) => !stopped)}
          aria-pressed={isHeroVideoStopped}
          aria-label={isHeroVideoStopped ? 'Play background video' : 'Pause background video'}
          className="absolute bottom-5 right-5 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-md text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {isHeroVideoStopped ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
        </button>
      </section>

      {heroReady && pageContent && (<>
      {/* Section 1: Core Capabilities */}
      <div className="w-full py-24 lg:py-32 bg-background">
        <div className="container">
          <ScrollAnimation>
            <section>
              <div className={SECTION_HEADER_CLASS}>
                <h2 className={SECTION_HEADING_CLASS}>Core Capabilities</h2>
              </div>

              <div
                ref={capabilityAreaRef}
                className="relative"
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setSelectedCapabilityId(null);
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 min-h-[32rem]">
                  {capabilities.map((cap) => (
                    <button
                      key={cap.viewId}
                      type="button"
                      aria-label={getContent(cap, 'title')}
                      aria-expanded={selectedCapabilityId === cap.viewId}
                      aria-controls={`capability-detail-${cap.viewId}`}
                      tabIndex={selectedCapabilityId === null ? 0 : -1}
                      onPointerEnter={(event) => {
                        // While a panel is unfolding, uncovered cards must not open a second one.
                        if (event.pointerType === 'mouse' && selectedCapabilityId === null) openCapabilityDetails(cap.viewId, event.currentTarget);
                      }}
                      onClick={(event) => {
                        capabilityTriggerRef.current = event.currentTarget;
                        openCapabilityDetails(cap.viewId, event.currentTarget);
                      }}
                      className="relative h-full min-h-[16rem] overflow-hidden rounded-md bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <CmsImage
                        src={getHomeSectionImageUrl(cap)}
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                        alt={cap.title}
                        fill
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="relative z-10 flex flex-col items-start justify-end h-full p-6">
                        {/* 🌍 getContent 적용 */}
                        <h3 className="font-semibold text-white text-xl">
                          {getContent(cap, 'title')}
                        </h3>
                      </div>
                    </button>
                  ))}
                </div>
                {/* The panel unfolds from the chosen card to the full width, then its text fades in. */}
                <AnimatePresence>
                  {selectedCapability && (
                    <motion.div
                      key={selectedCapability.viewId}
                      id={`capability-detail-${selectedCapability.viewId}`}
                      aria-live="polite"
                      role="region"
                      aria-label={`${getContent(selectedCapability, 'title')} capability details`}
                      initial={{ clipPath: `inset(${capabilityOrigin.top}px ${capabilityOrigin.right}px ${capabilityOrigin.bottom}px ${capabilityOrigin.left}px round 6px)` }}
                      animate={{ clipPath: 'inset(0px 0px 0px 0px round 6px)', transition: { duration: 0.9, ease: [0.65, 0, 0.35, 1] } }}
                      exit={{ clipPath: `inset(${capabilityOrigin.top}px ${capabilityOrigin.right}px ${capabilityOrigin.bottom}px ${capabilityOrigin.left}px round 6px)`, transition: { duration: 0.45, ease: [0.65, 0, 0.35, 1] } }}
                      className="absolute inset-0 z-20 overflow-hidden rounded-md bg-zinc-900"
                    >
                      <CmsImage
                        src={getHomeSectionImageUrl(selectedCapability)}
                        sizes="(min-width: 1280px) 1200px, 100vw"
                        alt={selectedCapability.title}
                        fill
                        priority
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-black/70" />
                      <button
                        type="button"
                        onClick={closeCapabilityDetails}
                        className="absolute right-4 top-4 z-30 flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/30 bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        aria-label={`Close ${getContent(selectedCapability, 'title')} capability details`}
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1, transition: { delay: 0.6, duration: 0.7, ease: 'easeOut' } }}
                        exit={{ opacity: 0, transition: { duration: 0.15 } }}
                        className="relative z-10 p-8 md:p-16 text-white h-full flex flex-col justify-center items-start text-left max-w-4xl"
                      >
                        {/* 🌍 getContent 적용 */}
                        <h3 className="font-semibold text-3xl md:text-4xl mb-5">{getContent(selectedCapability, 'title')}</h3>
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
      <div className="w-full pb-24 md:pb-28 bg-background">
        <div className="container">
          <ScrollAnimation delay={200}>
            <section>
              <div className={SECTION_HEADER_CLASS}>
                <h2 className={SECTION_HEADING_CLASS}>Research Topics</h2>
              </div>

              <div className="grid md:grid-cols-3 gap-6">
                {(pageContent.research_topics || []).map((topic) => (
                  <Link
                    key={topic.title}
                    href={resolvePublicResearchLink(topic.path)}
                    className="group relative h-[26rem] overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                  >
                    <div className="absolute inset-0 z-0">
                      <CmsImage
                        src={getHomeSectionImageUrl(topic)}
                        alt={topic.title}
                        fill
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    </div>

                    <div className="relative z-10 p-6 h-full flex flex-col justify-end text-white">
                      <div>
                        {/* 🌍 getContent 적용 */}
                        <h3 className="text-xl font-semibold mb-3 group-hover:underline underline-offset-4">{getContent(topic, 'title')}</h3>
                        <p className="text-base text-gray-200 line-clamp-3 leading-relaxed">
                          {getContent(topic, 'description')}
                        </p>
                        <p className="mt-4 text-sm font-medium text-white/80">
                          {t('home.btn.learn_more')} <span aria-hidden="true">→</span>
                        </p>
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
        <section className="w-full py-24 bg-muted/40 text-foreground">
          <div className="container">
            <div className={SECTION_HEADER_CLASS}>
              <h2 className={SECTION_HEADING_CLASS}>Research Highlights</h2>
            </div>
            <ResearchHighlightsSlider highlights={pageContent.research_highlights || []} />
          </div>
        </section>
      </ScrollAnimation>

      {/* Achievements & News Section */}
      <div className="w-full py-24 md:py-32 bg-background">
        <div className="container space-y-24">
          {/* Recent Achievements */}
          <ScrollAnimation>
            <section>
              <div className={SECTION_HEADER_CLASS}>
                <h2 className={SECTION_HEADING_CLASS}>Recent Achievements</h2>
                <Link href="/publications" className={SECTION_LINK_CLASS}>All publications</Link>
              </div>
              <HomePublicationRotation publications={HOME_PUBLICATIONS} />
            </section>
          </ScrollAnimation>

          {/* Latest News */}
          <ScrollAnimation>
            <section>
              <div className={SECTION_HEADER_CLASS}>
                <h2 className={SECTION_HEADING_CLASS}>Latest News</h2>
                <Link href="/board/news" className={SECTION_LINK_CLASS}>All news</Link>
              </div>

              {latestNews.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                  {/* Main Featured News */}
                  <Link
                    href={latestNews[0].type === 'notice' ? `/board/news/${latestNews[0].id}` : `/board/gallery/${latestNews[0].id}`}
                    className="group relative h-[24rem] overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none lg:h-auto"
                  >
                    <CmsImage
                      src={getHomeNewsThumbnailUrl(latestNews[0])}
                      alt={latestNews[0].title}
                      fill
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-white">
                      <p className="text-xs text-white/75 mb-2">{formatKind(latestNews[0].type)} · {new Date(latestNews[0].created_at).toLocaleDateString()}</p>
                      <h3 className="text-2xl md:text-3xl font-semibold leading-tight mb-3 group-hover:underline underline-offset-4">
                        {getContent(latestNews[0], 'title')}
                      </h3>
                      <p className="text-base text-white/85 line-clamp-2 max-w-xl">
                        {stripHtmlAndTruncate(getContent(latestNews[0], 'content'), 150)}
                      </p>
                    </div>
                  </Link>

                  {/* Side List */}
                  <div className="flex flex-col divide-y divide-border border-y border-border">
                    {latestNews.slice(1, 4).map(item => (
                      <Link
                        key={`${item.id}-${item.type}`}
                        href={item.type === 'notice' ? `/board/news/${item.id}` : `/board/gallery/${item.id}`}
                        className="group flex gap-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                      >
                        <div className="relative w-28 h-20 flex-shrink-0 overflow-hidden rounded-sm border border-border bg-muted/20">
                          <CmsImage src={getHomeNewsThumbnailUrl(item)} alt={item.title} fill className="object-cover" />
                        </div>
                        <div className="flex min-w-0 flex-col justify-center">
                          <p className={`${META_CLASS} mb-1`}>{formatKind(item.type)} · {new Date(item.created_at).toLocaleDateString()}</p>
                          <h3 className="text-base font-semibold leading-snug group-hover:underline underline-offset-4 mb-1 line-clamp-2 text-foreground">
                            {getContent(item, 'title')}
                          </h3>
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
      <div className="w-full pb-24 bg-background">
        <ScrollAnimation>
          <section className="container">
            <div className={SECTION_HEADER_CLASS}>
              <h2 className={SECTION_HEADING_CLASS}>Research Video</h2>
            </div>
            <div className="overflow-hidden rounded-md border border-border bg-muted">
              <div className="aspect-video">
                <iframe className="w-full h-full" src={pageContent.video_src} title="CMSL Laboratory Introduction Video" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen></iframe>
              </div>
            </div>
          </section>
        </ScrollAnimation>
      </div>
      </>)}
    </div>
  );
}
