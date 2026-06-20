'use client';

import {
  Columns2,
  Eye,
  EyeOff,
  FolderSearch,
  Grid2X2,
  Loader2,
  SlidersHorizontal,
  Square,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  VISUALIZATION_SPLIT_MODE_OPTIONS,
  type VisualizationSplitMode,
} from '@/components/simulation/visualizationSplitLayout';

const SPLIT_MODE_ICONS = {
  single: Square,
  'split-2': Columns2,
  'split-4': Grid2X2,
} satisfies Record<VisualizationSplitMode, typeof Square>;

interface VisualizationContextPanelProps {
  resultId: string | null;
  selectedField: string | null;
  fieldsAvailable: string[];
  currentTimestep: number;
  totalTimesteps: number;
  visualizationStatus: string | null;
  canOpenVisualization: boolean;
  canCloseVisualization: boolean;
  openVisualizationTitle: string;
  isOpeningVisualization: boolean;
  isClosingVisualization: boolean;
  splitMode: VisualizationSplitMode;
  selectedPaneLabel: string;
  onFieldChange: (field: string | null) => void;
  onOpenVisualization: () => void | Promise<void>;
  onCloseVisualization: () => void | Promise<void>;
  onSplitModeChange: (mode: VisualizationSplitMode) => void;
  onShowResultExplorerTab: () => void;
  onToolsPortalElementChange: (element: HTMLDivElement | null) => void;
}

export function VisualizationContextPanel({
  resultId,
  selectedField,
  fieldsAvailable,
  currentTimestep,
  totalTimesteps,
  visualizationStatus,
  canOpenVisualization,
  canCloseVisualization,
  openVisualizationTitle,
  isOpeningVisualization,
  isClosingVisualization,
  splitMode,
  selectedPaneLabel,
  onFieldChange,
  onOpenVisualization,
  onCloseVisualization,
  onSplitModeChange,
  onShowResultExplorerTab,
  onToolsPortalElementChange,
}: VisualizationContextPanelProps) {
  const fieldOptions = Array.from(new Set([selectedField, ...fieldsAvailable].filter(Boolean))) as string[];
  const activeField = selectedField ?? fieldOptions[0] ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto p-3">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Visualization</h2>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">result</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={resultId ?? '-'}>
                {resultId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">status</span>
              <span className="min-w-0 truncate text-right text-slate-900">{visualizationStatus ?? '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">timestep</span>
              <span className="font-mono text-slate-900">
                {currentTimestep || 0} / {totalTimesteps || '-'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] text-slate-500">Field</Label>
          {fieldOptions.length > 0 ? (
            <Select
              value={activeField ?? fieldOptions[0]}
              onValueChange={value => onFieldChange(value)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="field" />
              </SelectTrigger>
              <SelectContent>
                {fieldOptions.map(field => (
                  <SelectItem key={field} value={field}>
                    {field}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="flex h-8 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-400">
              -
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] text-slate-500">화면 분할</Label>
          <div className="grid grid-cols-3 gap-1">
            {VISUALIZATION_SPLIT_MODE_OPTIONS.map(option => {
              const Icon = SPLIT_MODE_ICONS[option.value];
              const isActive = splitMode === option.value;

              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={isActive ? 'default' : 'outline'}
                  size="sm"
                  className="h-8 gap-1 px-2 text-xs"
                  title={option.title}
                  aria-pressed={isActive}
                  onClick={() => onSplitModeChange(option.value)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {option.shortLabel}
                </Button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
            <span className="text-slate-500">제어 중</span>
            <span className="font-medium text-emerald-700">{selectedPaneLabel}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
            disabled={!canOpenVisualization || isOpeningVisualization}
            title={openVisualizationTitle}
            onClick={() => void onOpenVisualization()}
          >
            {isOpeningVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
            열기
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            disabled={!canCloseVisualization || isClosingVisualization}
            title="시각화 종료"
            onClick={() => void onCloseVisualization()}
          >
            {isClosingVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <EyeOff className="mr-1.5 h-3.5 w-3.5" />}
            닫기
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full text-xs"
          onClick={onShowResultExplorerTab}
        >
          <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
          Result Explorer
        </Button>

        <Separator />

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Viewer tools
          </div>
          <div
            ref={onToolsPortalElementChange}
            className="min-h-[360px] rounded-md border border-slate-200 bg-white p-2"
          >
            {!resultId && (
              <div className="flex min-h-[320px] items-center justify-center rounded border border-dashed border-slate-300 px-3 text-center text-xs text-slate-500">
                완료된 result를 열면 컬러맵, range, probe, profile, stats, export 도구가 여기에 표시됩니다.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
