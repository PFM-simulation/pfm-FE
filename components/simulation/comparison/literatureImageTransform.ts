import type { ImageCropRegion, LiteratureImageTransform } from '@/lib/api/literatureComparison';

export const ORIGINAL_IMAGE_TRANSFORM: LiteratureImageTransform = {
  rotation: 0,
  crop: { x: 0, y: 0, width: 1, height: 1 },
  zoom: 1,
};

/** Reject invalid rectangles instead of silently changing a saved comparison. */
export function isValidImageCrop(crop: ImageCropRegion): boolean {
  return [crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)
    && crop.x >= 0 && crop.y >= 0 && crop.width > 0 && crop.height > 0
    && crop.x + crop.width <= 1 + 1e-12
    && crop.y + crop.height <= 1 + 1e-12;
}

export function isValidLiteratureImageTransform(transform: LiteratureImageTransform): boolean {
  return [0, 90, 180, 270].includes(transform.rotation)
    && isValidImageCrop(transform.crop)
    && Number.isFinite(transform.zoom) && transform.zoom >= 1 && transform.zoom <= 4;
}

export interface ImageDisplayGeometry {
  width: number;
  height: number;
  rotationTransform: string;
  cropTransform: string;
}

/** SVG changes the viewport only; it never modifies or resamples the original bytes. */
export function imageDisplayGeometry(
  originalWidth: number,
  originalHeight: number,
  transform: LiteratureImageTransform,
): ImageDisplayGeometry {
  if (!Number.isFinite(originalWidth) || !Number.isFinite(originalHeight)
    || originalWidth <= 0 || originalHeight <= 0 || !isValidLiteratureImageTransform(transform)) {
    throw new Error('Check the image dimensions and selected region.');
  }

  const width = transform.crop.width * originalWidth;
  const height = transform.crop.height * originalHeight;
  const rotations = {
    0: '',
    90: `translate(${height} 0) rotate(90)`,
    180: `translate(${width} ${height}) rotate(180)`,
    270: `translate(0 ${width}) rotate(270)`,
  };

  return {
    width: transform.rotation % 180 === 0 ? width : height,
    height: transform.rotation % 180 === 0 ? height : width,
    rotationTransform: rotations[transform.rotation],
    cropTransform: `translate(${-transform.crop.x * originalWidth} ${-transform.crop.y * originalHeight})`,
  };
}

/** Drag selection is bounded to the original thumbnail; tiny accidental drags are ignored. */
export function imageCropFromDrag(
  start: { x: number; y: number },
  end: { x: number; y: number },
): ImageCropRegion | null {
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  if (![start.x, start.y, end.x, end.y].every(Number.isFinite)) return null;
  const x = Math.min(clamp(start.x), clamp(end.x));
  const y = Math.min(clamp(start.y), clamp(end.y));
  const width = Math.abs(clamp(start.x) - clamp(end.x));
  const height = Math.abs(clamp(start.y) - clamp(end.y));
  return width >= 0.01 && height >= 0.01 ? { x, y, width, height } : null;
}
