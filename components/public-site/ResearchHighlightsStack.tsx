'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { getCmsMediaUrl } from '@/lib/cmsUtils';
import { useHomePaperThumbnail } from './useHomePaperThumbnail';

export interface ResearchHighlight {
  title: string;
  authors: string;
  journal: string;
  year: string;
  description: string;
  description_ko?: string;
  category: string;
  image?: string;
  image_asset_id?: number | string | null;
  doi: string;
}

/** Distance from the viewport top where cards stick (below the fixed 60px site header). */
const STICKY_TOP_PX = 96;
/** Each later card sticks a little lower so the edges of the cards underneath stay visible. */
const STACK_OFFSET_PX = 14;
/** How much a card shrinks for every card stacked on top of it. */
const SCALE_STEP = 0.04;

interface ResearchHighlightsStackProps {
  highlights: ResearchHighlight[];
}

/**
 * Research highlights as large cards that stick near the top while scrolling.
 * Each following card slides up over the previous one, which shrinks slightly, so the papers appear one at a time.
 */
export function ResearchHighlightsStack({ highlights }: ResearchHighlightsStackProps) {
  const stackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ target: stackRef, offset: ['start start', 'end end'] });

  if (highlights.length === 0) {
    return <p className="py-16 text-center text-sm text-muted-foreground">No highlights available.</p>;
  }

  return (
    <div ref={stackRef} className="relative" aria-label="Research highlights" role="list">
      {highlights.map((highlight, index) => (
        <HighlightCard
          key={`${highlight.title}-${index}`}
          highlight={highlight}
          index={index}
          count={highlights.length}
          progress={scrollYProgress}
        />
      ))}
    </div>
  );
}

interface HighlightCardProps {
  highlight: ResearchHighlight;
  index: number;
  count: number;
  progress: MotionValue<number>;
}

function HighlightCard({ highlight, index, count, progress }: HighlightCardProps) {
  const { language } = useLanguage();
  const imageUrl = getCmsMediaUrl(highlight, 'image', 'image_asset_id');
  const { src, srcSet, onError } = useHomePaperThumbnail(imageUrl);
  // A card starts shrinking once it is stuck and the next one begins to cover it.
  const start = index / count;
  const scale = useTransform(progress, [start, 1], [1, 1 - (count - 1 - index) * SCALE_STEP]);
  const description = language === 'ko' && highlight.description_ko ? highlight.description_ko : highlight.description;
  const hasLink = Boolean(highlight.doi);

  const content = (
    <>
      <div className="relative flex min-h-56 items-center justify-center bg-white p-6 md:w-1/2 md:p-10">
        {imageUrl ? (
          // Static variants are already resized; srcset bypasses a second runtime image transformation.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            srcSet={srcSet}
            onError={onError}
            sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
            alt={highlight.title}
            loading="lazy"
            decoding="async"
            className="max-h-full w-full object-contain"
          />
        ) : null}
      </div>
      <div className="flex flex-col justify-center gap-6 p-6 text-white md:w-1/2 md:p-12">
        <div className="flex items-center justify-between text-sm">
          <span className="text-white/70">{highlight.category}</span>
          <span className="tabular-nums text-white/50">{highlight.year}</span>
        </div>
        <h3 className="text-2xl font-semibold leading-tight tracking-tight underline-offset-4 group-hover:underline md:text-3xl lg:text-4xl">
          {highlight.title}
        </h3>
        <p className="line-clamp-5 text-base leading-relaxed text-white/80 md:line-clamp-6">{description}</p>
        <div className="space-y-1.5 border-t border-white/10 pt-5 text-sm text-white/60">
          <p className="line-clamp-1"><span className="font-semibold text-white/80">Authors:</span> {highlight.authors}</p>
          <p><span className="font-semibold text-white/80">Published in:</span> <span className="italic">{highlight.journal}</span></p>
        </div>
        {hasLink && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-white/80">
            Read paper <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </>
  );

  const cardClass = 'group flex h-full w-full flex-col overflow-hidden rounded-md border border-white/10 bg-zinc-900 text-left md:flex-row';

  return (
    <div
      role="listitem"
      className="sticky h-[min(80vh,680px)] pb-8"
      style={{ top: STICKY_TOP_PX + index * STACK_OFFSET_PX }}
    >
      <motion.div style={{ scale }} className="h-full origin-top">
        {hasLink ? (
          <a
            href={highlight.doi}
            target="_blank"
            rel="noopener noreferrer"
            className={`${cardClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`}
          >
            {content}
          </a>
        ) : (
          <div className={cardClass}>{content}</div>
        )}
      </motion.div>
    </div>
  );
}
