'use client';

import { useState } from 'react';
import { Download, Expand, Loader2, RotateCw } from 'lucide-react';
import { chatImageFilename, type ChatImage } from '@/lib/api/chatImages';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useChatImage } from './useChatImage';

/** Display, enlarge and download one authenticated original without generating another image. */
export function ChatOriginalImage({ sessionId, image }: { sessionId: string; image: ChatImage }) {
  const { t } = useOptionalLanguage();
  const [expanded, setExpanded] = useState(false);
  const { elementRef, status, objectUrl, retry } = useChatImage(sessionId, image, expanded);
  const description = image.altText || t('simulation2.chat.imageDescription');

  return (
    <figure ref={elementRef} className="my-2 min-w-0 max-w-full">
      {objectUrl ? (
        <>
          <button type="button" onClick={() => setExpanded(true)} aria-label={t('simulation2.chat.imageExpand')}
            className="block max-w-full rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {/* The authenticated original stays in a local object URL; Next image optimization would create another file. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={objectUrl} alt={description} width={image.width} height={image.height}
              decoding="async" className="h-auto max-h-[32rem] max-w-full rounded-md object-contain" />
          </button>
          <div className="mt-1 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setExpanded(true)}>
              <Expand className="mr-1.5 h-4 w-4" />{t('simulation2.chat.imageExpand')}
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <a href={objectUrl} download={chatImageFilename(image)}>
                <Download className="mr-1.5 h-4 w-4" />{t('simulation2.chat.imageDownload')}
              </a>
            </Button>
          </div>
        </>
      ) : (
        <div className="flex min-h-24 items-center justify-center gap-2 rounded-md border p-3 text-xs text-muted-foreground"
          style={{ aspectRatio: `${image.width} / ${image.height}`, maxHeight: '32rem' }} role="status">
          {status === 'loading' && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
          <span>{t(status === 'error' ? 'simulation2.chat.imageUnavailable' : 'simulation2.chat.imageLoading')}</span>
          {status === 'error' && <Button size="sm" variant="ghost" type="button" onClick={retry} aria-label={t('simulation2.chat.imageRetry')}>
            <RotateCw className="h-4 w-4" />
          </Button>}
        </div>
      )}
      <Dialog open={expanded && !!objectUrl} onOpenChange={setExpanded}>
        <DialogContent className="max-h-[95dvh] w-[95vw] max-w-[95vw] overflow-auto p-4" aria-describedby={undefined}>
          <DialogTitle className="pr-6 text-sm">{description}</DialogTitle>
          {objectUrl && <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={objectUrl} alt={description} width={image.width} height={image.height}
              decoding="async" className="mx-auto h-auto max-h-[75dvh] max-w-full object-contain" />
            <a href={objectUrl} download={chatImageFilename(image)} className="inline-flex items-center justify-center gap-2 text-sm text-primary underline">
              <Download className="h-4 w-4" />{t('simulation2.chat.imageDownload')}
            </a>
          </>}
        </DialogContent>
      </Dialog>
    </figure>
  );
}
