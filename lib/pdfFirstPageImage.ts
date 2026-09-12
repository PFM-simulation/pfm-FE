const PDF_CONTENT_TYPE = 'application/pdf';
const PREVIEW_CONTENT_TYPE = 'image/jpeg';
const PREVIEW_MAX_WIDTH_PX = 1200;
const PREVIEW_MAX_HEIGHT_PX = 1697;
const PREVIEW_QUALITY = 0.9;

function buildPreviewFileName(): string {
  return `publication-first-page-${Date.now()}.jpg`;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error('PDF 첫 페이지 이미지를 생성하지 못했습니다.'));
    }, PREVIEW_CONTENT_TYPE, PREVIEW_QUALITY);
  });
}

/** Renders only page 1 in the browser and returns a CMS-uploadable JPEG. */
export async function createPdfFirstPageImage(pdfFile: File): Promise<File> {
  if (pdfFile.type !== PDF_CONTENT_TYPE && !pdfFile.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('PDF 파일만 선택할 수 있습니다.');
  }

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();

  const pdfData = new Uint8Array(await pdfFile.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data: pdfData });

  try {
    const pdfDocument = await loadingTask.promise;
    const firstPage = await pdfDocument.getPage(1);
    const naturalViewport = firstPage.getViewport({ scale: 1 });
    const viewport = firstPage.getViewport({
      scale: Math.min(
        PREVIEW_MAX_WIDTH_PX / naturalViewport.width,
        PREVIEW_MAX_HEIGHT_PX / naturalViewport.height,
      ),
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await firstPage.render({
      canvas,
      viewport,
      background: '#ffffff',
    }).promise;

    const previewBlob = await canvasToJpegBlob(canvas);
    canvas.width = 1;
    canvas.height = 1;

    return new File([previewBlob], buildPreviewFileName(), {
      type: PREVIEW_CONTENT_TYPE,
      lastModified: Date.now(),
    });
  } finally {
    await loadingTask.destroy();
  }
}
