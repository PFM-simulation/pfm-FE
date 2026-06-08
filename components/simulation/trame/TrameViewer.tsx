'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

import { getLabserverClient } from '@/lib/api/labserver';
import { describeLabserverError, type LabserverErrorPresentation } from '@/lib/api/labserverErrors';
import type { ViewerMode } from '@/lib/api/labserverTrameClient';

interface TrameViewerProps {
  sessionId: string;
  className?: string;
}

/**
 * Lab Server Gateway viewer iframe. interactive(?mode=trame)를 우선 시도하고
 * 503/502/504면 PNG polling viewer로 fallback한다(resolveViewerMode). 사용자는 탭으로 강제 전환도 가능.
 * NEXT_PUBLIC_LAB_SERVER_URL이 설정된 경우에만 의미가 있으므로 부모가 gate한다.
 */
export function TrameViewer({ sessionId, className }: TrameViewerProps) {
  const client = getLabserverClient();
  const [mode, setMode] = useState<ViewerMode | null>(null);
  const [resolving, setResolving] = useState(true);
  const [fallback, setFallback] = useState<LabserverErrorPresentation | null>(null);
  const resolveSeq = useRef(0);

  const resolve = useCallback(async () => {
    const seq = ++resolveSeq.current;
    setResolving(true);
    setFallback(null);
    try {
      const resolution = await client.resolveViewerMode(sessionId);
      if (seq !== resolveSeq.current) return;
      setMode(resolution.mode);
      if (resolution.fallbackReason) {
        setFallback(describeLabserverError(resolution.fallbackReason));
      }
    } catch (err) {
      if (seq !== resolveSeq.current) return;
      // resolveViewerMode가 503/502/504 외 오류를 throw한 경우: PNG로라도 시도.
      setMode('png');
      setFallback(describeLabserverError(err));
    } finally {
      if (seq === resolveSeq.current) setResolving(false);
    }
  }, [client, sessionId]);

  useEffect(() => {
    void resolve();
  }, [resolve]);

  const iframeUrl = mode === 'interactive'
    ? client.interactiveViewerUrl(sessionId)
    : client.pngViewerUrl(sessionId);

  return (
    <div className={className}>
      <div className="mb-2 flex items-center gap-1.5">
        <Button
          size="sm"
          variant={mode === 'interactive' ? 'default' : 'outline'}
          disabled={resolving}
          onClick={() => setMode('interactive')}
        >
          Interactive
        </Button>
        <Button
          size="sm"
          variant={mode === 'png' ? 'default' : 'outline'}
          disabled={resolving}
          onClick={() => setMode('png')}
        >
          PNG
        </Button>
        {resolving && <Loader2 className="ml-1 h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {fallback && mode === 'png' && (
        <Alert className="mb-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Interactive viewer를 사용할 수 없어 PNG viewer로 전환했습니다. ({fallback.title})
          </AlertDescription>
        </Alert>
      )}

      {mode && (
        <iframe
          key={`${mode}-${sessionId}`}
          src={iframeUrl}
          title="Lab Server Trame Viewer"
          className="h-[500px] w-full rounded-md border-0 max-md:h-[400px] max-sm:h-[300px]"
          allow="autoplay; fullscreen"
          sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
        />
      )}
    </div>
  );
}
