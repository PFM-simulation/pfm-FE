import { describe, expect, it } from 'vitest';

import { parseCompositeLayout, parsePositiveIntegerInput } from './CompositeDialog';
import { parseCustomScalarRange } from './TrameControlPanel';
import { buildExportDownloadFilename } from './TrameExportCenter';
import type { ExportJobStatusResponse } from '@/lib/api/labserverTrameClient';

type TestExportFile = {
  name: string;
  relative_path?: string;
  size_bytes?: number;
  media_type?: string;
};

describe('trame review fixes', () => {
  it('keeps a single exported file name when downloading an export job', () => {
    expect(buildExportDownloadFilename(exportJob({ files: [{ name: 'frame_001.png' }] }))).toBe(
      'frame_001.png',
    );
  });

  it('adds a useful fallback extension when an export download contains multiple files', () => {
    expect(buildExportDownloadFilename(exportJob({ type: 'screenshot', files: [] }))).toBe('exp_1.png');
    expect(
      buildExportDownloadFilename(
        exportJob({
          type: 'screenshot',
          files: [{ name: 'a.png' }, { name: 'b.png' }],
        }),
      ),
    ).toBe('exp_1.zip');
    expect(buildExportDownloadFilename(exportJob({ type: 'animation', files: [] }))).toBe('exp_1.zip');
  });

  it('rejects blank custom scalar range fields instead of converting them to zero', () => {
    expect(parseCustomScalarRange('', '10')).toBeNull();
    expect(parseCustomScalarRange('   ', '10')).toBeNull();
    expect(parseCustomScalarRange('0', '10')).toEqual([0, 10]);
  });

  it('requires composite layout inputs to be positive integers', () => {
    expect(parsePositiveIntegerInput('12')).toBe(12);
    expect(parsePositiveIntegerInput(' 12 ')).toBe(12);
    expect(parsePositiveIntegerInput('0')).toBeNull();
    expect(parsePositiveIntegerInput('-1')).toBeNull();
    expect(parsePositiveIntegerInput('1.5')).toBeNull();
    expect(parsePositiveIntegerInput('')).toBeNull();
  });

  it('parses a complete composite layout only when every dimension is valid', () => {
    expect(parseCompositeLayout('2', '1200', '800')).toEqual({
      columns: 2,
      width: 1200,
      height: 800,
    });
    expect(parseCompositeLayout('2', '-1200', '800')).toBeNull();
  });
});

function exportJob(
  overrides: Partial<Pick<ExportJobStatusResponse, 'type'>> & { files?: TestExportFile[] } = {},
): ExportJobStatusResponse {
  return {
    job_id: 'exp_1',
    session_id: 'viz_1',
    type: overrides.type ?? 'screenshot',
    status: 'completed',
    progress: 1,
    planned_frames: 1,
    partial: false,
    files: overrides.files?.map((file) => ({
      name: file.name,
      relative_path: file.relative_path ?? file.name,
      size_bytes: file.size_bytes ?? 1,
      media_type: file.media_type ?? 'image/png',
    })) ?? [
      {
        name: 'frame_001.png',
        relative_path: 'frame_001.png',
        size_bytes: 1,
        media_type: 'image/png',
      },
    ],
    environment: {},
    created_at: '2026-06-08T00:00:00.000Z',
  };
}
