import React from 'react';
import Image from 'next/image';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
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

  if (resolvedItems.length === 0) {
    return (
      <div className="rounded-lg overflow-hidden elegant-shadow aspect-video w-full flex items-center justify-center bg-gray-50">
        <p className="text-muted-foreground text-sm">No media available</p>
      </div>
    );
  }

  return (
    <Carousel className="w-full elegant-shadow rounded-lg bg-white border relative group">
      <CarouselContent>
        {resolvedItems.map((item, index) => (
          <CarouselItem key={getMediaItemKey(item, index)}>
            <div className="flex flex-col">
              {/* 미디어 영역 */}
              <div className="aspect-video bg-white relative flex items-center justify-center overflow-hidden rounded-t-lg">
                {item.type === 'video' ? (
                  <video
                    src={item.url}
                    className="w-full h-full object-contain"
                    autoPlay 
                    loop 
                    muted 
                    playsInline
                  />
                ) : (
                  <Image
                    src={item.url}
                    alt={item.alt || `Slide ${index + 1}`}
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-contain"
                    unoptimized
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
        className="left-4 h-10 w-10 border border-border/50 bg-background/80 hover:bg-background shadow-md opacity-0 group-hover:opacity-100 transition-all duration-200" 
      />
      <CarouselNext 
        className="right-4 h-10 w-10 border border-border/50 bg-background/80 hover:bg-background shadow-md opacity-0 group-hover:opacity-100 transition-all duration-200" 
      />
    </Carousel>
  );
}
