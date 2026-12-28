import type { InterfaceThicknessArtifact } from '@/lib/api/interfaceThickness';

export const thicknessDownloads: [InterfaceThicknessArtifact, string][] = [
  ['summary.json', '요약 JSON'],
  ['points.csv', '측정점별 계면 두께 CSV'],
  ['thickness_vs_frame.png', '계면 두께 그래프 PNG'],
];

/** Preserve the original session name except for unsafe path characters and filesystem limits. */
export function thicknessDownloadName(file: InterfaceThicknessArtifact, title?: string): string {
  const base = file === 'points.csv' ? 'interface_thickness_by_point.csv' : file;
  const clean = title?.trim().replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/, '');
  let prefix = '';
  let remaining = 255 - base.length - 1;
  const encoder = new TextEncoder();
  for (const char of clean ?? '') {
    remaining -= encoder.encode(char).length;
    if (remaining < 0) break;
    prefix += char;
  }
  return prefix ? `${prefix}_${base}` : base;
}
