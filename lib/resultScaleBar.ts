export interface ResultScaleBar { pixels: number; coordinateLength: number; label: string }
export interface ScaleProjection { width: number; height: number; parallelScale: number; parallelProjection: boolean }
const METRES: Record<string, number> = { m: 1, mm: 1e-3, um: 1e-6, nm: 1e-9 };

/** VTK parallelScale is half the vertical world extent; use CSS pixels for a DOM overlay. */
export function resultScaleBar(view: ScaleProjection, coordinateUnit: string | null | undefined): ResultScaleBar | null {
  const factor = coordinateUnit ? METRES[coordinateUnit] : undefined;
  if (!factor || !view.parallelProjection || ![view.width, view.height, view.parallelScale].every(n => Number.isFinite(n) && n > 0)
    || view.width < 80 || view.height < 60) return null;
  const perPixel = 2 * view.parallelScale / view.height;
  const target = Math.min(140, view.width * 0.22) * perPixel;
  if (!Number.isFinite(target) || target <= 0) return null;
  const order = 10 ** Math.floor(Math.log10(target));
  const length = ([5, 2, 1].find(n => n * order <= target) ?? 1) * order;
  const metres = length * factor, pixels = length / perPixel;
  if (![length, metres, pixels].every(n => Number.isFinite(n) && n > 0)) return null;
  const display = metres >= 1 ? { factor: 1, unit: 'm' } : metres >= 1e-3 ? { factor: 1e-3, unit: 'mm' } : metres >= 1e-6 ? { factor: 1e-6, unit: 'µm' } : { factor: 1e-9, unit: 'nm' };
  return { pixels, coordinateLength: length, label: `${Number((metres / display.factor).toPrecision(6))} ${display.unit}` };
}

/** Paint the same numerical bar into downloaded PNGs, scaled from the visible viewport. */
export function paintResultScaleBar(context: CanvasRenderingContext2D, bar: ResultScaleBar, ratio = 1, placement?: { left: number; top: number; width: number; height: number }): void {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  const x = placement ? (placement.left + 12) * ratio : 16 * ratio;
  const y = placement ? (placement.top + placement.height - 14) * ratio : context.canvas.height - 24 * ratio;
  const width = bar.pixels * ratio;
  context.save(); context.font = `${12 * ratio}px sans-serif`;
  const box = Math.max(width, context.measureText(bar.label).width) + 20 * ratio;
  context.fillStyle = 'rgba(255,255,255,0.92)';
  if (placement) context.fillRect(placement.left * ratio, placement.top * ratio, placement.width * ratio, placement.height * ratio);
  else context.fillRect(x - 10 * ratio, y - 29 * ratio, box, 43 * ratio);
  context.fillStyle = '#132238'; context.textAlign = 'left'; context.fillText(bar.label, x, y - 12 * ratio);
  context.strokeStyle = '#132238'; context.lineWidth = 2 * ratio; context.beginPath();
  context.moveTo(x, y - 5 * ratio); context.lineTo(x, y + 5 * ratio); context.moveTo(x, y); context.lineTo(x + width, y); context.moveTo(x + width, y - 5 * ratio); context.lineTo(x + width, y + 5 * ratio); context.stroke(); context.restore();
}
