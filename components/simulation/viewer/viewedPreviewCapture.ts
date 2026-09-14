/** Reduces an already rendered scene to a small PNG without requesting any output data. */
export async function resizeViewedPreview(imageDataUrl: string): Promise<string> {
  const image = new Image();
  image.src = imageDataUrl;
  await image.decode();
  const scale = Math.min(1, 480 / image.width, 320 / image.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Preview canvas unavailable');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

/** Hidden tabs, offscreen viewers and zero-size render targets are not user-viewed frames. */
export function isViewedPreviewVisible(container: HTMLElement | null): boolean {
  if (!container || document.visibilityState !== 'visible') return false;
  const bounds = container.getBoundingClientRect();
  const style = getComputedStyle(container);
  return style.visibility !== 'hidden' && style.display !== 'none' && bounds.width > 0 && bounds.height > 0
    && bounds.bottom > 0 && bounds.right > 0 && bounds.top < window.innerHeight && bounds.left < window.innerWidth;
}
