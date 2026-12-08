export interface VtkScalarBarLayoutHelper {
  getLastSize: () => number[];
  getAxisTextStyle: () => Record<string, unknown>;
  getTickTextStyle: () => Record<string, unknown>;
  getBoxSizeByReference: () => number[];
  setTopTitle: (value: boolean) => void;
  setAxisTitlePixelOffset: (value: number) => void;
  setTickLabelPixelOffset: (value: number) => void;
  setBoxPosition: (value: number[]) => void;
  updateTextureAtlas: () => unknown;
  recomputeBarSegments: (sizes: unknown) => void;
  getRenderable?: () => {
    getScalarsToColors: () => { getUseAboveRangeColor?: () => boolean } | null;
  };
}

interface ScalarBarLayoutActor {
  getAxisTextStyle: () => Record<string, unknown>;
  getTickTextStyle: () => Record<string, unknown>;
  getAxisTitlePixelOffset: () => number;
  getTickLabelPixelOffset: () => number;
  getBoxPosition: () => number[];
  getBoxSize: () => number[];
}

/** Color strip bounds as fractions of the render viewport (top-left origin). */
export interface VtkScalarBarStripRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Converts a VTK normalized-device rectangle into top-left viewport fractions. */
function toStripRect(x: number, y: number, width: number, height: number): VtkScalarBarStripRect {
  return { left: (x + 1) / 2, top: (1 - (y + height)) / 2, width: width / 2, height: height / 2 };
}

/**
 * Mirrors vtk.js `recomputeBarSegments`: the colored "ticks" segment starts one
 * `segSpace` into the bar and stops one `segSpace` before its end (NaN/below/above
 * swatches are disabled by the viewer). Returns the segment's start and length along
 * the bar axis in the same NDC units as the bar, so the outline has no blank band.
 */
function ticksSegmentSpan(
  helper: VtkScalarBarLayoutHelper,
  barStart: number,
  barLength: number,
  vertical: boolean,
  segSizeOnAxis: number,
): [number, number] {
  const segSpace = vertical ? 0.01 : 0.02;
  const haveAbove = !!helper.getRenderable?.().getScalarsToColors()?.getUseAboveRangeColor?.();
  const fraction = haveAbove ? 1 - 3 * segSpace - segSizeOnAxis : 1 - 2 * segSpace;
  return [barStart + segSpace * barLength, Math.max(0, fraction) * barLength];
}

/**
 * Uses VTK setters only: helper methods are frozen by vtk.js in production.
 * `onStripRect` receives the colored strip bounds, mirroring VTK's bar sizing
 * (box minus tick band and title band), so overlays can outline only the strip.
 */
export function createScalarBarAutoLayout(
  actor: ScalarBarLayoutActor,
  horizontal = false,
  onStripRect?: (rect: VtkScalarBarStripRect) => void,
) {
  return (helper: VtkScalarBarLayoutHelper) => {
    Object.assign(helper.getAxisTextStyle(), actor.getAxisTextStyle());
    Object.assign(helper.getTickTextStyle(), actor.getTickTextStyle());
    helper.setTopTitle(true);
    helper.setAxisTitlePixelOffset(actor.getAxisTitlePixelOffset());
    helper.setTickLabelPixelOffset(actor.getTickLabelPixelOffset());
    const [left, bottom] = actor.getBoxPosition();
    const [width, height] = actor.getBoxSize();
    const box = helper.getBoxSizeByReference();
    box[0] = width;
    box[1] = height;
    const sizes = helper.updateTextureAtlas();
    if (horizontal) {
      helper.setBoxPosition([left, bottom]);
      helper.recomputeBarSegments(sizes);
      const viewportHeight = helper.getLastSize()[1];
      const titleHeight = (sizes as { titleHeight?: number }).titleHeight ?? 0;
      if (viewportHeight > 0) {
        const titleBand = 2 * (titleHeight + actor.getAxisTitlePixelOffset()) / viewportHeight;
        const viewportWidth = helper.getLastSize()[0];
        const tickWidth = (sizes as { tickWidth?: number }).tickWidth ?? 0;
        const segWidth = viewportWidth > 0 ? (2 * tickWidth - 8) / viewportWidth : 0;
        const [stripLeft, stripWidth] = ticksSegmentSpan(helper, left, width, false, segWidth);
        onStripRect?.(toStripRect(stripLeft, bottom, stripWidth, height - titleBand));
      }
      // VTK places horizontal ticks and titles above the same strip by default.
      // Keep ticks above and move the title below without changing the bar geometry.
      helper.setAxisTitlePixelOffset(-height * helper.getLastSize()[1] / 2);
      return;
    }
    const pixels = helper.getLastSize()[1];
    const titleHeight = (sizes as { titleHeight?: number }).titleHeight ?? 14;
    const titleSpace = pixels > 0 ? 2 * (titleHeight + actor.getAxisTitlePixelOffset()) / pixels : 0;
    // Reserve the title band below the vertical bar, not above it.
    const viewportWidth = helper.getLastSize()[0];
    const tickWidth = (sizes as { tickWidth?: number }).tickWidth ?? 0;
    const tickGap = actor.getTickLabelPixelOffset();
    const ticksOnRight = left + width / 2 >= 0 && viewportWidth > 0;
    const tickBand = viewportWidth > 0 ? 2 * (tickWidth + tickGap) / viewportWidth : 0;
    // VTK reserves tick space on the left. Move only the computed strip when
    // the legend is on the right, then place its tick labels outside that strip.
    helper.setBoxPosition([ticksOnRight ? left - tickBand : left, bottom + titleSpace]);
    helper.recomputeBarSegments(sizes);
    if (pixels > 0 && viewportWidth > 0) {
      const tickHeight = (sizes as { tickHeight?: number }).tickHeight ?? 0;
      const [stripBottom, stripHeight] = ticksSegmentSpan(
        helper, bottom + titleSpace, height - titleSpace, true, 2 * tickHeight / pixels,
      );
      onStripRect?.(toStripRect(ticksOnRight ? left : left + tickBand, stripBottom, width - tickBand, stripHeight));
    }
    if (ticksOnRight) {
      helper.setBoxPosition([left, bottom + titleSpace]);
      helper.setTickLabelPixelOffset(-width * viewportWidth / 2);
    }
    // Title anchor is the bar top. Move it to the original box bottom in pixels.
    // Set this AFTER segment layout so a negative offset cannot enlarge the bar.
    helper.setAxisTitlePixelOffset(pixels > 0 ? -height * pixels / 2 : 0);
  };
}
