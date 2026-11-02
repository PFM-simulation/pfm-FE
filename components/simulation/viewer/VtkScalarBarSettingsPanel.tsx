'use client';

import { RotateCcw, Settings2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPanelPosition } from '@/hooks/useAnchoredPanelPosition';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';

import {
  DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS,
  VTK_SCALAR_BAR_FONT_SIZE_MAX,
  VTK_SCALAR_BAR_FONT_SIZE_MIN,
  type VtkScalarBarTextSettings,
} from './vtkColorMaps';

interface ScalarBarTextSectionProps {
  automaticColor: string;
  color: string | null;
  colorInputId: string;
  size: number;
  sizeLabel: string;
  title: string;
  onColorChange: (color: string | null) => void;
  onSizeChange: (size: number) => void;
}

function ScalarBarTextSection({
  automaticColor,
  color,
  colorInputId,
  size,
  sizeLabel,
  title,
  onColorChange,
  onSizeChange,
}: ScalarBarTextSectionProps) {
  const { t } = useOptionalLanguage();
  const effectiveColor = color ?? automaticColor;

  return (
    <section className="space-y-2 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] p-2.5">
      <h3 className="text-xs font-semibold text-[var(--pfm-text,#132238)]">{title}</h3>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <Label className="text-[0.6875rem]" htmlFor={`${colorInputId}-size`}>
            {t('simulation2.vtk.scalarBarFontSize')}
          </Label>
          <output
            id={`${colorInputId}-size`}
            className="font-mono text-[0.6875rem] tabular-nums text-[var(--pfm-text-muted,#5d6b7c)]"
          >
            {size}px
          </output>
        </div>
        <Slider
          aria-label={sizeLabel}
          min={VTK_SCALAR_BAR_FONT_SIZE_MIN}
          max={VTK_SCALAR_BAR_FONT_SIZE_MAX}
          step={1}
          value={[size]}
          onValueChange={values => onSizeChange(values[0] ?? size)}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-[0.6875rem]" htmlFor={colorInputId}>
          {t('simulation2.vtk.scalarBarFontColor')}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={colorInputId}
            type="color"
            value={effectiveColor}
            aria-label={`${title} ${t('simulation2.vtk.scalarBarFontColor')}`}
            className="h-9 w-11 shrink-0 cursor-pointer p-1"
            onChange={event => onColorChange(event.target.value)}
          />
          <span className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] uppercase text-[var(--pfm-text-muted,#5d6b7c)]">
            {color === null
              ? t('simulation2.vtk.scalarBarAutomaticColor')
              : color}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 px-2 text-[0.6875rem]"
            disabled={color === null}
            onClick={() => onColorChange(null)}
          >
            {t('simulation2.vtk.scalarBarUseAutomaticColor')}
          </Button>
        </div>
      </div>
    </section>
  );
}

export interface VtkScalarBarSettingsPanelProps {
  triggerSide?: 'left' | 'right';
  automaticColor: string;
  horizontalPlacement: 'left' | 'right';
  settings: VtkScalarBarTextSettings;
  verticalAlignment: 'bottom' | 'top';
  onSettingsChange: (settings: VtkScalarBarTextSettings) => void;
}

/** Keeps scalar-bar text controls beside the movable legend without a modal layer. */
export function VtkScalarBarSettingsPanel({
  triggerSide = 'right',
  automaticColor,
  horizontalPlacement,
  settings,
  verticalAlignment,
  onSettingsChange,
}: VtkScalarBarSettingsPanelProps) {
  const { t } = useOptionalLanguage();
  const inputIdPrefix = useId();
  const panelId = `${inputIdPrefix}-panel`;
  const descriptionId = `${inputIdPrefix}-description`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const panelPosition = useAnchoredPanelPosition(isOpen, triggerRef, panelRef, horizontalPlacement, verticalAlignment);

  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (containerRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      onClick={event => event.stopPropagation()}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') setIsOpen(false);
      }}
      onPointerDown={event => event.stopPropagation()}
      onWheel={event => event.stopPropagation()}
    >
      <Button
        ref={triggerRef}
        type="button"
        variant="secondary"
        size="icon"
        title={t('simulation2.vtk.scalarBarSettings')}
        aria-label={t('simulation2.vtk.scalarBarSettings')}
        aria-controls={panelId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        data-vtk-scalar-bar-settings-trigger="true"
        className={`pointer-events-auto absolute top-1/2 z-40 -translate-y-1/2 rounded-full border border-white/25 bg-slate-950/75 text-white shadow-md backdrop-blur hover:bg-slate-900 hover:text-white ${triggerSide === 'left' ? 'right-full mr-1' : 'left-full ml-1'}`}
        onClick={() => setIsOpen(open => !open)}
      >
        <Settings2 className="h-4 w-4" aria-hidden="true" />
      </Button>

      {isOpen ? createPortal(
        <section
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={t('simulation2.vtk.scalarBarSettings')}
          aria-describedby={descriptionId}
          data-vtk-scalar-bar-settings-panel="true"
          className="pointer-events-auto fixed z-[90] w-[min(20rem,calc(100vw-20px))] overflow-y-auto overscroll-contain rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-[var(--card-padding,12px)] text-[var(--pfm-text,#132238)] shadow-xl"
          style={panelPosition}
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--pfm-border,#d9e2ec)] pb-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">{t('simulation2.vtk.scalarBarSettings')}</h2>
              <p
                id={descriptionId}
                className="mt-0.5 text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]"
              >
                {t('simulation2.vtk.scalarBarSettingsDescription')}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              aria-label={t('simulation2.close')}
              onClick={() => setIsOpen(false)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="mt-3 space-y-2.5">
            <ScalarBarTextSection
              automaticColor={automaticColor}
              color={settings.fieldNameFontColor}
              colorInputId={`${inputIdPrefix}-field-name-color`}
              size={settings.fieldNameFontSize}
              sizeLabel={`${t('simulation2.vtk.scalarBarFieldNameText')} ${t('simulation2.vtk.scalarBarFontSize')}`}
              title={t('simulation2.vtk.scalarBarFieldNameText')}
              onColorChange={fieldNameFontColor => onSettingsChange({
                ...settings,
                fieldNameFontColor,
              })}
              onSizeChange={fieldNameFontSize => onSettingsChange({
                ...settings,
                fieldNameFontSize,
              })}
            />
            <ScalarBarTextSection
              automaticColor={automaticColor}
              color={settings.valueFontColor}
              colorInputId={`${inputIdPrefix}-value-color`}
              size={settings.valueFontSize}
              sizeLabel={`${t('simulation2.vtk.scalarBarValueText')} ${t('simulation2.vtk.scalarBarFontSize')}`}
              title={t('simulation2.vtk.scalarBarValueText')}
              onColorChange={valueFontColor => onSettingsChange({
                ...settings,
                valueFontColor,
              })}
              onSizeChange={valueFontSize => onSettingsChange({
                ...settings,
                valueFontSize,
              })}
            />
          </div>

          <div className="mt-3 flex justify-end border-t border-[var(--pfm-border,#d9e2ec)] pt-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs"
              onClick={() => onSettingsChange(DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS)}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t('simulation2.vtk.scalarBarResetTextStyle')}
            </Button>
          </div>
        </section>, document.fullscreenElement ?? document.body,
      ) : null}
    </div>
  );
}
