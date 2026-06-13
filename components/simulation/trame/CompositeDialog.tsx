'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Download, AlertCircle, Grid2x2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { getLabserverClient } from '@/lib/api/labserver';
import { describeLabserverError, type LabserverErrorPresentation } from '@/lib/api/labserverErrors';
import type { CompositePanel, CompositeRepresentation } from '@/lib/api/labserverTrameClient';
import { VISUALIZATION_COLORMAPS } from '../visualizationConstants';

// composite는 surface-family만 허용 (volume 제외).
const COMPOSITE_REPRESENTATIONS: CompositeRepresentation[] = [
  'surface',
  'surface_with_edges',
  'wireframe',
  'points',
];

export function parsePositiveIntegerInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;

  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function parseCompositeLayout(
  columns: string,
  width: string,
  height: string,
): { columns: number; width: number; height: number } | null {
  const parsedColumns = parsePositiveIntegerInput(columns);
  const parsedWidth = parsePositiveIntegerInput(width);
  const parsedHeight = parsePositiveIntegerInput(height);

  if (!parsedColumns || !parsedWidth || !parsedHeight) {
    return null;
  }

  return { columns: parsedColumns, width: parsedWidth, height: parsedHeight };
}

interface CompositeDialogProps {
  sessionId: string;
  fieldsAvailable?: string[];
  trigger?: React.ReactNode;
}

interface PanelDraft {
  field: string;
  timestep: string;
  colormap: string;
  representation: CompositeRepresentation;
}

export function CompositeDialog({ sessionId, fieldsAvailable, trigger }: CompositeDialogProps) {
  const defaultField = fieldsAvailable?.[0] ?? '';
  const [open, setOpen] = useState(false);
  const [panels, setPanels] = useState<PanelDraft[]>([
    { field: defaultField, timestep: '0', colormap: 'coolwarm', representation: 'surface' },
  ]);
  const [columns, setColumns] = useState('2');
  const [width, setWidth] = useState('1200');
  const [height, setHeight] = useState('800');
  const [transparent, setTransparent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LabserverErrorPresentation | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const addPanel = () =>
    setPanels((prev) => [
      ...prev,
      { field: defaultField, timestep: '0', colormap: 'coolwarm', representation: 'surface' },
    ]);

  const removePanel = (idx: number) => setPanels((prev) => prev.filter((_, i) => i !== idx));

  const updatePanel = (idx: number, patch: Partial<PanelDraft>) =>
    setPanels((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    if (previewUrl) {
      setPreviewUrl(null);
    }

    const requestPanels: CompositePanel[] = panels
      .filter((p) => p.field.trim())
      .map((p) => ({
        field: p.field.trim(),
        timestep: Number(p.timestep) || 0,
        colormap: p.colormap,
        representation: p.representation,
      }));

    if (requestPanels.length === 0) {
      setError({ kind: 'user_input', status: 400, title: '입력 오류', message: '최소 1개 패널의 field를 입력하세요.', retriable: false, logOnly: false });
      setBusy(false);
      return;
    }

    const parsedLayout = parseCompositeLayout(columns, width, height);
    if (!parsedLayout) {
      setError({
        kind: 'user_input',
        status: 400,
        title: '입력 오류',
        message: '열 개수, 가로, 세로 크기는 올바른 양의 정수여야 합니다.',
        retriable: false,
        logOnly: false,
      });
      setBusy(false);
      return;
    }

    try {
      const blob = await getLabserverClient().createComposite(sessionId, {
        panels: requestPanels,
        columns: parsedLayout.columns,
        width: parsedLayout.width,
        height: parsedLayout.height,
        transparent,
      });
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      const presentation = describeLabserverError(err);
      if (presentation.logOnly) console.warn('[trame] composite schema error:', err);
      setError(presentation);
    } finally {
      setBusy(false);
    }
  }, [panels, columns, width, height, transparent, sessionId, previewUrl]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm">
            <Grid2x2 className="mr-1.5 h-4 w-4" /> Composite
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Composite 멀티패널</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            {panels.map((panel, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_auto_1fr_1fr_auto] items-end gap-2 rounded-md border p-2">
                <PanelField label="Field">
                  {fieldsAvailable && fieldsAvailable.length > 0 ? (
                    <Select value={panel.field} onValueChange={(v) => updatePanel(idx, { field: v })}>
                      <SelectTrigger className="h-8"><SelectValue placeholder="field" /></SelectTrigger>
                      <SelectContent>
                        {fieldsAvailable.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input value={panel.field} onChange={(e) => updatePanel(idx, { field: e.target.value })} className="h-8" placeholder="field" />
                  )}
                </PanelField>
                <PanelField label="t">
                  <Input value={panel.timestep} onChange={(e) => updatePanel(idx, { timestep: e.target.value })} className="h-8 w-16" inputMode="numeric" />
                </PanelField>
                <PanelField label="Colormap">
                  <Select value={panel.colormap} onValueChange={(v) => updatePanel(idx, { colormap: v })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {VISUALIZATION_COLORMAPS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </PanelField>
                <PanelField label="Representation">
                  <Select value={panel.representation} onValueChange={(v) => updatePanel(idx, { representation: v as CompositeRepresentation })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {COMPOSITE_REPRESENTATIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </PanelField>
                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={panels.length <= 1} onClick={() => removePanel(idx)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addPanel}>
              <Plus className="mr-1.5 h-4 w-4" /> 패널 추가
            </Button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <PanelField label="Columns">
              <Input value={columns} onChange={(e) => setColumns(e.target.value)} className="h-8" inputMode="numeric" />
            </PanelField>
            <PanelField label="Width">
              <Input value={width} onChange={(e) => setWidth(e.target.value)} className="h-8" inputMode="numeric" />
            </PanelField>
            <PanelField label="Height">
              <Input value={height} onChange={(e) => setHeight(e.target.value)} className="h-8" inputMode="numeric" />
            </PanelField>
            <div className="flex flex-col justify-end">
              <Label className="text-[11px] text-muted-foreground">Transparent</Label>
              <Switch checked={transparent} onCheckedChange={setTransparent} className="mt-1.5" />
            </div>
          </div>

          {error && (
            <Alert variant={error.retriable ? 'default' : 'destructive'}>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error.title}: {error.message}</AlertDescription>
            </Alert>
          )}

          <div className="flex items-center gap-2">
            <Button onClick={() => void generate()} disabled={busy}>
              {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Grid2x2 className="mr-1.5 h-4 w-4" />}
              생성
            </Button>
            {previewUrl && (
              <a href={previewUrl} download={`composite_${sessionId}.png`}>
                <Button variant="outline">
                  <Download className="mr-1.5 h-4 w-4" /> 다운로드
                </Button>
              </a>
            )}
          </div>

          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="composite preview" className="w-full rounded-md border" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PanelField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-[11px] text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
