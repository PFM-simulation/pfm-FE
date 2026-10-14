'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { readLocalVtkFiles, type LocalVtkGeometry } from '@/components/simulation/viewer/localVtkFiles';

interface LocalVtkUploadState {
  geometry: LocalVtkGeometry[];
  isLoading: boolean;
  error: string | null;
  selectFiles: (files: FileList | File[]) => Promise<void>;
}

/** Owns local read/parse state and ignores stale file selections. */
export function useLocalVtkUpload(): LocalVtkUploadState {
  const generationRef = useRef(0);
  const [geometry, setGeometry] = useState<LocalVtkGeometry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { generationRef.current += 1; }, []);

  const selectFiles = useCallback(async (selected: FileList | File[]) => {
    const files = Array.from(selected);
    if (files.length === 0) return;
    const generation = ++generationRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const next = await readLocalVtkFiles(files);
      if (generation !== generationRef.current) return;
      setGeometry(next);
    } catch (cause) {
      if (generation !== generationRef.current) return;
      setError(cause instanceof Error ? cause.message : 'VTK 파일을 읽지 못했습니다.');
    } finally {
      if (generation === generationRef.current) setIsLoading(false);
    }
  }, []);

  return { geometry, isLoading, error, selectFiles };
}
