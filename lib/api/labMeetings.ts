import { apiRequest } from '@/lib/apiClient';
import { downloadBinary, encodePathSegment, withQuery, type BinaryDownload } from './http';

/** Metadata returned by the PFM API; binary content is fetched separately. */
export interface LabMeetingFile {
  fileId: string;
  folderId: string;
  meetingDate: string | null;
  /** NAS에서 직접 추가된 파일은 사이트 사용자 계정을 알 수 없다. */
  uploaderAccountId: string | null;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  downloadPath: string;
  previewPath: string;
  /** Optional during rollout of the API capability contract. */
  previewAvailable?: boolean;
}

export interface LabMeetingFilePage {
  items: LabMeetingFile[];
  page: number;
  size: number;
  total: number;
}

export interface LabMeetingFolder {
  folderId: string;
  name: string;
  meetingDate: string | null;
  parentFolderId: string | null;
  createdAt: string;
  /** API가 환경별 NAS Proposals 경로에 연결한 공유 게시판이다. */
  isSharedBoard?: boolean;
}

export interface LabMeetingFolderPage {
  items: LabMeetingFolder[];
  page: number;
  size: number;
  total: number;
}

const filesPath = '/api/v1/lab-meetings/files';
const foldersPath = '/api/v1/lab-meetings/folders';
const filePath = (fileId: string) => `${filesPath}/${encodePathSegment(fileId)}`;
const folderPath = (folderId: string) => `${foldersPath}/${encodePathSegment(folderId)}`;

/** Empty folders persist on the PFM API server, independently of their file contents. */
export function listLabMeetingFolders(page = 1): Promise<LabMeetingFolderPage> {
  return apiRequest<LabMeetingFolderPage>(withQuery(foldersPath, { page, size: 100 }));
}

export function createLabMeetingFolder(name: string, parentFolderId: string | null = null): Promise<LabMeetingFolder> {
  return apiRequest<LabMeetingFolder>(foldersPath, {
    method: 'POST',
    body: JSON.stringify(parentFolderId ? { name, parentFolderId } : { name }),
  });
}

export function deleteLabMeetingFolder(folderId: string): Promise<void> {
  return apiRequest<void>(folderPath(folderId), { method: 'DELETE' });
}

/** The API filters by folder ID and returns 1-based pages of at most 100 files. */
export function listLabMeetingFiles(page = 1, folderId?: string): Promise<LabMeetingFilePage> {
  return apiRequest<LabMeetingFilePage>(withQuery(filesPath, { folder_id: folderId, page, size: 100 }));
}

/** Older API deployments only supported PDF/PPTX previews. */
export function canPreviewLabMeetingFile(file: LabMeetingFile): boolean {
  return file.previewAvailable ?? ['application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'].includes(file.contentType);
}

export function getLabMeetingFile(fileId: string): Promise<LabMeetingFile> {
  return apiRequest<LabMeetingFile>(filePath(fileId));
}

/** Upload an original file without a client extension or size cap. */
export function uploadLabMeetingFile(folderId: string, file: File): Promise<LabMeetingFile> {
  if (file.size === 0) {
    throw new Error('빈 파일은 업로드할 수 없습니다.');
  }

  const body = new FormData();
  body.append('folder_id', folderId);
  body.append('file', file);
  return apiRequest<LabMeetingFile>(filesPath, { method: 'POST', body });
}

/** Only a constructed API path is used; upstream metadata paths are never followed directly. */
export function downloadLabMeetingFile(file: LabMeetingFile): Promise<BinaryDownload> {
  return downloadBinary(`${filePath(file.fileId)}/content`, file.fileName);
}

/** Preview-capable documents are returned as PDF by the server. */
export function previewLabMeetingFile(file: Pick<LabMeetingFile, 'fileId' | 'fileName'>): Promise<BinaryDownload> {
  return downloadBinary(`${filePath(file.fileId)}/preview`, `${file.fileName.replace(/\.[^.]+$/, '')}.pdf`);
}

export function deleteLabMeetingFile(fileId: string): Promise<void> {
  return apiRequest<void>(filePath(fileId), { method: 'DELETE' });
}

/** Move an existing file without reuploading or changing its public identity. */
export function moveLabMeetingFile(fileId: string, folderId: string): Promise<LabMeetingFile> {
  return apiRequest<LabMeetingFile>(filePath(fileId), {
    method: 'PATCH',
    body: JSON.stringify({ folderId }),
  });
}
