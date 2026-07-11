'use client';

import { useId } from 'react';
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
import { Separator } from '@/components/ui/separator';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import {
  VISUALIZATION_SPLIT_MODE_OPTIONS,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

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
  splitCapabilities: VisualizationSplitCapabilities;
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
  splitCapabilities,
  selectedPaneLabel,
  onFieldChange,
  onOpenVisualization,
  onCloseVisualization,
  onSplitModeChange,
  onShowResultExplorerTab,
  onToolsPortalElementChange,
}: VisualizationContextPanelProps) {
  const { t } = useOptionalLanguage();
  const splitCapabilityHintId = useId();
  const hasUnavailableSplitMode = !splitCapabilities['split-2'] || !splitCapabilities['split-4'];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto p-3">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">{t('simulation2.tabs.visualization')}</h2>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.result')}</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={resultId ?? '-'}>
                {resultId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.status')}</span>
              <span className="min-w-0 truncate text-right text-slate-900">{visualizationStatus ?? '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.visualization.timestep')}</span>
              <span className="font-mono text-slate-900">
                {currentTimestep || 0} / {totalTimesteps || '-'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">{t('simulation2.context.field')}</p>
          {fieldsAvailable.length > 0 || selectedField ? (
            <CustomFieldSelector
              selectedField={selectedField}
              fieldsAvailable={fieldsAvailable}
              triggerClassName="h-8 text-xs [@media(pointer:coarse)]:h-11"
              inputClassName="h-8 [@media(pointer:coarse)]:h-11"
              compact
              onFieldChange={value => onFieldChange(value)}
            />
          ) : (
            <div className="flex h-8 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-400">
              -
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">{t('simulation2.context.splitMode')}</p>
          <div className="grid grid-cols-3 gap-1">
            {VISUALIZATION_SPLIT_MODE_OPTIONS.map(option => {
              const Icon = SPLIT_MODE_ICONS[option.value];
              const isActive = splitMode === option.value;
              const isAvailable = splitCapabilities[option.value];
              const optionTitle = t(option.titleKey);
              const unavailableReason = t('simulation2.context.splitUnavailable');
              const buttonTitle = isAvailable
                ? optionTitle
                : `${optionTitle}. ${unavailableReason}`;

              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={isActive ? 'default' : 'outline'}
                  size="sm"
                  className="h-8 gap-1 px-2 text-xs [@media(pointer:coarse)]:h-11"
                  disabled={!isAvailable}
                  title={buttonTitle}
                  aria-label={buttonTitle}
                  aria-describedby={!isAvailable ? splitCapabilityHintId : undefined}
                  aria-pressed={isActive}
                  onClick={() => onSplitModeChange(option.value)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {option.shortLabel}
                </Button>
              );
            })}
          </div>
          {hasUnavailableSplitMode && (
            <p id={splitCapabilityHintId} className="text-[10px] leading-4 text-amber-700">
              {t('simulation2.context.splitUnavailable')}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
            <span className="text-slate-500">{t('simulation2.context.activePane')}</span>
            <span className="font-medium text-blue-700">{selectedPaneLabel}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs [@media(pointer:coarse)]:h-11"
            disabled={!canOpenVisualization || isOpeningVisualization}
            title={openVisualizationTitle}
            onClick={() => void onOpenVisualization()}
          >
            {isOpeningVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.open')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs [@media(pointer:coarse)]:h-11"
            disabled={!canCloseVisualization || isClosingVisualization}
            title={t('simulation2.closeVisualization')}
            onClick={() => void onCloseVisualization()}
          >
            {isClosingVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <EyeOff className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.close')}
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full text-xs [@media(pointer:coarse)]:h-11"
          onClick={onShowResultExplorerTab}
        >
          <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
          {t('simulation2.tabs.resultExplorer')}
        </Button>

        <Separator />

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t('simulation2.context.viewerTools')}
          </div>
          <div
            ref={onToolsPortalElementChange}
            className="min-h-[360px] rounded-md border border-slate-200 bg-white p-2"
          >
            {!resultId && (
              <div className="flex min-h-[320px] items-center justify-center rounded border border-dashed border-slate-300 px-3 text-center text-xs text-slate-500">
                {t('simulation2.context.viewerToolsEmpty')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
