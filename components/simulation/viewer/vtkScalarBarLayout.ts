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
}

interface ScalarBarLayoutActor {
  getAxisTextStyle: () => Record<string, unknown>;
  getTickTextStyle: () => Record<string, unknown>;
  getAxisTitlePixelOffset: () => number;
  getTickLabelPixelOffset: () => number;
  getBoxPosition: () => number[];
  getBoxSize: () => number[];
}

/** Uses VTK setters only: helper methods are frozen by vtk.js in production. */
export function createScalarBarAutoLayout(actor: ScalarBarLayoutActor, horizontal = false) {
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
    if (ticksOnRight) {
      helper.setBoxPosition([left, bottom + titleSpace]);
      helper.setTickLabelPixelOffset(-width * viewportWidth / 2);
    }
    // Title anchor is the bar top. Move it to the original box bottom in pixels.
    // Set this AFTER segment layout so a negative offset cannot enlarge the bar.
    helper.setAxisTitlePixelOffset(pixels > 0 ? -height * pixels / 2 : 0);
  };
}
