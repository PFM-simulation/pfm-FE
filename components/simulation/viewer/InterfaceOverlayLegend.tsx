'use client';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';
import { interfaceIdColor } from './vtkInterfaceOverlay';

export function InterfaceOverlayLegend({ overlay }: { overlay: NonNullable<VtkRectilinearPointCloud['interfaceOverlay']> }) {
  const { language } = useOptionalLanguage();
  const en = language === 'en';
  return <div data-testid="interface-overlay-legend" className="pointer-events-none absolute bottom-2 left-2 max-w-[90%] rounded bg-white/95 px-2 py-1 text-xs text-slate-900 shadow">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong>{overlay.baseField}</strong>
      {overlay.ids.length <= 8 && overlay.ids.map(id => <span className="inline-flex items-center gap-1" key={id}>
        <span className="inline-block h-3 w-3 border border-slate-400" style={{ backgroundColor: `rgb(${interfaceIdColor(id).join(',')})` }} />ID {id}
      </span>)}
      <span>■ {en ? 'Interfaces' : '계면'}: rP2 &gt; {overlay.threshold}</span>
    </div>
    {overlay.maskedPointCount === 0 && <span>{en ? 'No interfaces exceed this threshold.' : '현재 임계값을 넘는 계면이 없습니다.'}</span>}
  </div>;
}
