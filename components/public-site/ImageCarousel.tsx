'use client';

import React, { useEffect, useState } from 'react';
import { CmsImage } from '@/components/cms/CmsImage';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { getMediaItemKey } from './mediaItemKeys';
import { resolveCmsAssetUrl } from '@/lib/cmsUtils';

export interface MediaItem {
  url: string;
  type?: 'image' | 'video';
  alt?: string;
}

export type ImageCarouselItem = Partial<MediaItem> | null | undefined;

interface ImageCarouselProps {
  items: ImageCarouselItem[];
}

function isMediaItemObject(item: ImageCarouselItem): item is Partial<MediaItem> {
  return !!item && typeof item === 'object';
}

export function resolveImageCarouselItems(items: ImageCarouselItem[] = []): MediaItem[] {
  return items
    .filter(isMediaItemObject)
    .map(item => ({ ...item, url: resolveCmsAssetUrl(item.url) }))
    .filter((item): item is MediaItem => Boolean(item.url));
}

export function ImageCarousel({ items }: ImageCarouselProps) {
  const resolvedItems = resolveImageCarouselItems(items);
  const [api, setApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(1);

  useEffect(() => {
    if (!api) return;

    const updateCurrentSlide = () => setCurrentSlide(api.selectedScrollSnap() + 1);
    updateCurrentSlide();
    api.on('select', updateCurrentSlide);
    api.on('reInit', updateCurrentSlide);

    return () => {
      api.off('select', updateCurrentSlide);
      api.off('reInit', updateCurrentSlide);
    };
  }, [api]);

  if (resolvedItems.length === 0) {
    return (
      <div className="rounded-lg overflow-hidden elegant-shadow aspect-video w-full flex items-center justify-center bg-gray-50">
        <p className="text-muted-foreground text-sm">No media available</p>
      </div>
    );
  }

  return (
    <Carousel
      aria-label="Research media"
      className="group relative w-full rounded-lg border bg-white elegant-shadow"
      setApi={setApi}
    >
      <p aria-atomic="true" aria-live="polite" className="sr-only">
        Slide {currentSlide} of {resolvedItems.length}: {resolvedItems[currentSlide - 1]?.alt || 'Research media'}
      </p>
      <CarouselContent>
        {resolvedItems.map((item, index) => (
          <CarouselItem
            aria-label={`${index + 1} of ${resolvedItems.length}`}
            key={getMediaItemKey(item, index)}
          >
            <div className="flex flex-col">
              {/* 미디어 영역 */}
              <div className="aspect-video bg-white relative flex items-center justify-center overflow-hidden rounded-t-lg">
                {item.type === 'video' ? (
                  <video
                    src={item.url}
                    className="w-full h-full object-contain"
                    controls
                    muted 
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  <CmsImage
                    src={item.url}
                    alt={item.alt || `Slide ${index + 1}`}
                    fill
                    sizes="(min-width: 1000px) 952px, calc(100vw - 48px)"
                    className="object-contain"
                  />
                )}
              </div>
              
              {/* --- ⬇️ 캡션(Alt Text) 영역 추가 ⬇️ --- */}
              {item.alt && (
                <div className="p-3 bg-gray-50/50 border-t text-center">
                  <p className="text-sm text-muted-foreground font-medium">
                    {item.alt}
                  </p>
                </div>
              )}
              {/* --- ⬆️ 추가 완료 ⬆️ --- */}
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      
      {/* 화살표 스타일 */}
      <CarouselPrevious 
        aria-label="Previous research media"
        className="left-4 h-10 w-10 border border-border/50 bg-background/80 opacity-0 shadow-md transition-[opacity,background-color] duration-200 hover:bg-background focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:opacity-100"
      />
      <CarouselNext 
        aria-label="Next research media"
        className="right-4 h-10 w-10 border border-border/50 bg-background/80 opacity-0 shadow-md transition-[opacity,background-color] duration-200 hover:bg-background focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:opacity-100"
      />
    </Carousel>
  );
}
