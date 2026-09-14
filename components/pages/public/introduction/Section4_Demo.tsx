'use client';

import type { JSX } from 'react';
import GradientText from '@/components/reactbits/GradientText';
import { DemoVideoCard, type DemoItem } from './DemoVideoCard';
import styles from './Section4_Demo.module.css';

export type { DemoItem } from './DemoVideoCard';

interface Section4Props {
  title: string;
  description: string;
  items?: DemoItem[];
}

/** Assemble the introduction demo list without reserving empty viewport-height tracks. */
export function Section4_Demo({ title, description, items = [] }: Section4Props): JSX.Element {
  return (
    <section className="relative py-16 md:py-24 bg-black border-b border-white/10">
      <div className="container mx-auto px-6 md:px-12 flex flex-col items-center">
        <div className="w-full mb-12 text-center">
          <h2 className="text-4xl md:text-6xl font-bold mb-4 flex justify-center">
            <GradientText colors={['#40ffaa', '#4079ff', '#40ffaa', '#4079ff', '#40ffaa']}
              animationSpeed={5} showBorder={false}>
              {title}
            </GradientText>
          </h2>
          <p className="text-gray-400 text-lg md:text-xl max-w-3xl mx-auto leading-relaxed break-keep whitespace-pre-wrap">
            {description}
          </p>
        </div>
        <div className={styles.videos}>
          {items.length > 0 ? items.map((item, index) => (
            <DemoVideoCard key={`${item.videoUrl}-${index}`} item={item} />
          )) : (
            <div className="text-center text-gray-500 py-20">No demo videos available.</div>
          )}
        </div>
      </div>
    </section>
  );
}
