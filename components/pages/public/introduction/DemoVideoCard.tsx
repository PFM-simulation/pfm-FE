'use client';

import type { JSX } from 'react';
import styles from './Section4_Demo.module.css';

export interface DemoItem {
  title: string;
  videoUrl: string;
}

/** Native muted autoplay loops independently of page scrolling. */
export function DemoVideoCard({ item }: { item: DemoItem }): JSX.Element {
  return (
    <div className={styles.card} data-demo-card>
      <h3 className={styles.title}>{item.title}</h3>
      <div className={styles.videoFrame}>
        <video src={item.videoUrl || undefined} className={styles.video}
          autoPlay loop playsInline muted controls preload="metadata"
          onLoadedMetadata={({ currentTarget }) => {
            currentTarget.defaultPlaybackRate = 2;
            currentTarget.playbackRate = 2;
          }}
          aria-label={`${item.title} demonstration video`} />
      </div>
    </div>
  );
}
