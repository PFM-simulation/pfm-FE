import type { DownloadChunkWriter } from './chunks';

export interface DownloadFileSink {
  write: DownloadChunkWriter;
  close: () => Promise<void>;
  abort: (reason?: unknown) => Promise<void>;
}
interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<{ createWritable: () => Promise<DownloadFileSink> }>;
}

export function supportsDirectFileSave(): boolean {
  return typeof window !== 'undefined' && typeof (window as SavePickerWindow).showSaveFilePicker === 'function';
}

/** Invoke from the download click before any I/O await to retain user activation. */
export async function openDownloadFile(filename: string, signal: AbortSignal): Promise<DownloadFileSink> {
  signal.throwIfAborted();
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) throw new Error('이 브라우저는 직접 파일 저장을 지원하지 않습니다.');
  const handle = await picker.call(window, { suggestedName: filename });
  signal.throwIfAborted();
  const writable = await handle.createWritable();
  if (signal.aborted) {
    await writable.abort(signal.reason).catch(() => {});
    signal.throwIfAborted();
  }
  return writable;
}
