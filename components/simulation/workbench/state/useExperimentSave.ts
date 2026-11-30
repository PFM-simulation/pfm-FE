'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { saveExperiment, type ExperimentSaveRequest, type SavedExperiment } from '@/lib/api/experiments';
import type { ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { ViewerWorkspaceCapture } from './ViewerWorkspaceContext';

export interface ExperimentCapture {
  workspace: ViewerWorkspaceCapture;
  png: string;
  presentation: Record<string, unknown>;
}

/** 현재 화면을 고정하고 네트워크 재시도에는 같은 저장 UUID와 본문을 사용한다. */
export function useExperimentSave(selection: (capture: ViewerWorkspaceCapture) => ViewerWorkspaceSelection | null,
  capture: () => Promise<ExperimentCapture>) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const active = useRef<AbortController | null>(null);
  const locked = useRef(false);
  const [state, setState] = useState<{ epoch: number; request: ExperimentSaveRequest | null; saved: SavedExperiment | null }>({ epoch, request: null, saved: null });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { active.current?.abort(); locked.current = false; setPending(false); setError(null);
    return () => { active.current?.abort(); };
  }, [epoch]);
  const current = state.epoch === epoch ? state : { request: null, saved: null };
  const prepare = async () => {
    if (locked.current) return;
    locked.current = true; setPending(true); setError(null);
    setState({ epoch, request: null, saved: null });
    try {
      const frame = await capture();
      const selected = selection(frame.workspace);
      if (!selected) throw new Error('결과가 표시된 뒤 다시 저장해 주세요.');
      const screenshotPng = await boundedPng(frame.png);
      if (getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, saved: null, request: { saveId: crypto.randomUUID(), title: '저장한 실험',
        selection: selected, screenshotPng, presentation: frame.presentation } });
    } catch (cause) { if (getAuthSessionEpoch() === epoch) setError(cause instanceof Error ? cause.message : '화면을 저장할 수 없습니다.'); }
    finally { if (getAuthSessionEpoch() === epoch) { locked.current = false; setPending(false); } }
  };
  const submit = async (title: string) => {
    if (!current.request || locked.current) return;
    locked.current = true; setPending(true); setError(null);
    const request = { ...current.request, title: title.trim() };
    // 실패 응답 이후에는 같은 본문을 유지한다. 새 제목은 새 화면 캡처에서 입력한다.
    setState({ epoch, request, saved: null });
    const controller = new AbortController(); active.current = controller;
    try {
      const saved = await saveExperiment(request, controller.signal);
      if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setState({ epoch, request, saved });
    } catch (cause) { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setError(cause instanceof Error ? cause.message : '저장 요청을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.'); }
    finally { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) { locked.current = false; setPending(false); } }
  };
  return { ...current, pending, error, prepare, submit, epoch };
}

/** 화면의 비율을 유지하며 서버의 PNG 크기·해상도 계약에 맞춘다. */
async function boundedPng(url: string): Promise<string> {
  const image = new Image(); image.src = url; await image.decode();
  let scale = Math.min(1, 1600 / image.naturalWidth, 1200 / image.naturalHeight);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.floor(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('화면 이미지 생성에 실패했습니다.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const content = canvas.toDataURL('image/png').split(',')[1];
    if (atob(content).length <= 1048576) return content;
    scale *= 0.75;
  }
  throw new Error('화면 이미지의 크기를 줄이지 못했습니다.');
}
