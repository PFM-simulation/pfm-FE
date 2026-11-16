import {
  COMPARISON_IMAGE_MAX_BYTES, COMPARISON_IMAGE_MAX_HEIGHT, COMPARISON_IMAGE_MAX_WIDTH,
} from '@/lib/api/literatureComparison';

/** Literature bytes remain unchanged; validate before sending an immutable PNG. */
export async function readLiteraturePng(file: File, signal: AbortSignal): Promise<string> {
  if (file.type !== 'image/png' || file.size === 0 || file.size > COMPARISON_IMAGE_MAX_BYTES) {
    throw new Error('Choose a PNG up to 1 MiB and 1600 × 1200 pixels.');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (signal.aborted) throw signal.reason;
  if ([137, 80, 78, 71, 13, 10, 26, 10].some((byte, index) => bytes[index] !== byte)) {
    throw new Error('Choose a valid PNG image.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    if (signal.aborted) throw signal.reason;
    if (image.naturalWidth > COMPARISON_IMAGE_MAX_WIDTH || image.naturalHeight > COMPARISON_IMAGE_MAX_HEIGHT) {
      throw new Error('Choose a PNG up to 1600 × 1200 pixels. The original is preserved as uploaded.');
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Read the PNG again.'));
      reader.readAsDataURL(file);
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** A bounded appearance screenshot keeps camera/aspect ratio; it is not raw numerical evidence. */
export async function boundSimulationCapture(imageDataUrl: string): Promise<string> {
  if (!imageDataUrl.startsWith('data:image/png;base64,')) throw new Error('Capture the simulation view as a PNG.');
  const image = new Image();
  image.src = imageDataUrl;
  await image.decode();
  const scale = Math.min(1, COMPARISON_IMAGE_MAX_WIDTH / image.naturalWidth, COMPARISON_IMAGE_MAX_HEIGHT / image.naturalHeight);
  let output = imageDataUrl;
  if (scale < 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Capture the visible simulation again.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    output = canvas.toDataURL('image/png');
  }
  const base64 = output.split(',')[1];
  const byteSize = base64.length * 3 / 4 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (byteSize > COMPARISON_IMAGE_MAX_BYTES) throw new Error('Reduce the viewer area and capture again to keep the PNG within 1 MiB.');
  return output;
}
