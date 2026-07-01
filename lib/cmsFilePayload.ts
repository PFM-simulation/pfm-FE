export const CMS_IMAGE_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const CMS_ATTACHMENT_FILE_MAX_BYTES = 10 * 1024 * 1024;

export interface CmsAttachmentPayload {
  name: string;
  url: string;
  type?: string;
  size?: number;
}

function formatFileSizeLimit(sizeBytes: number): string {
  return `${Math.floor(sizeBytes / 1024 / 1024)}MB`;
}

function assertMaxFileSize(file: File, maxBytes: number, label: string) {
  if (file.size > maxBytes) {
    throw new Error(`${label}은 ${formatFileSizeLimit(maxBytes)} 이하만 등록할 수 있습니다.`);
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('현재 환경에서는 파일을 읽을 수 없습니다.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
        return;
      }

      reject(new Error('파일을 data URL로 변환하지 못했습니다.'));
    };
    reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

export async function readCmsImageFileAsDataUrl(
  file: File,
  label = '이미지 파일',
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`${label}은 이미지 파일만 등록할 수 있습니다.`);
  }

  assertMaxFileSize(file, CMS_IMAGE_FILE_MAX_BYTES, label);
  return readFileAsDataUrl(file);
}

export async function readCmsAttachmentFileAsDataUrl(
  file: File,
  label = '첨부파일',
): Promise<string> {
  assertMaxFileSize(file, CMS_ATTACHMENT_FILE_MAX_BYTES, label);
  return readFileAsDataUrl(file);
}

export async function buildCmsAttachmentPayload(file: File): Promise<CmsAttachmentPayload> {
  const url = await readCmsAttachmentFileAsDataUrl(file);

  return {
    name: file.name,
    url,
    ...(file.type ? { type: file.type } : {}),
    size: file.size,
  };
}

export async function buildCmsAttachmentPayloads(files: File[]): Promise<CmsAttachmentPayload[]> {
  const attachments: CmsAttachmentPayload[] = [];

  for (const file of files) {
    attachments.push(await buildCmsAttachmentPayload(file));
  }

  return attachments;
}
