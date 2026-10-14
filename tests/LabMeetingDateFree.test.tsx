import { describe, expect, it, vi } from 'vitest';
import { createLabMeetingFolder, LAB_MEETING_MAX_FILE_BYTES, listLabMeetingFiles, moveLabMeetingFile, uploadLabMeetingFile } from '@/lib/api/labMeetings';

const apiRequest = vi.hoisted(() => vi.fn());

vi.mock('@/lib/apiClient', () => ({ apiRequest }));

describe('Lab Meeting folder ID transport', () => {
  it('creates a folder with only a name', async () => {
    await createLabMeetingFolder('Weekly notes');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/lab-meetings/folders', {
      method: 'POST', body: JSON.stringify({ name: 'Weekly notes' }),
    });
  });

  it('creates a child folder inside the selected folder', async () => {
    await createLabMeetingFolder('10/13', 'developer-team-id');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/lab-meetings/folders', {
      method: 'POST', body: JSON.stringify({ name: '10/13', parentFolderId: 'developer-team-id' }),
    });
  });

  it('uploads and lists PDF files by folder ID without a date', async () => {
    const file = new File(['%PDF-1.7'], 'notes.pdf', { type: 'application/pdf' });
    await uploadLabMeetingFile('folder-1', file);
    const [, options] = apiRequest.mock.calls[0];
    expect(options.body.get('folder_id')).toBe('folder-1');
    expect(options.body.has('meeting_date')).toBe(false);
    expect(options.body.get('file')).toBe(file);

    await listLabMeetingFiles(1, 'folder-1');
    expect(apiRequest.mock.calls[1][0]).toContain('folder_id=folder-1');
  });

  it('uploads PPTX originals and rejects unsupported file types', async () => {
    apiRequest.mockClear();
    const slides = new File(['pptx bytes'], 'slides.PPTX', {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });

    await uploadLabMeetingFile('folder-1', slides);
    const [path, options] = apiRequest.mock.calls[0];
    expect(path).toBe('/api/v1/lab-meetings/files');
    expect(options.body.get('file')).toBe(slides);
    expect(options.body.get('folder_id')).toBe('folder-1');

    const unsupported = new File(['text'], 'notes.docx');
    expect(() => uploadLabMeetingFile('folder-1', unsupported)).toThrow('PDF 또는 PPTX 파일만 업로드할 수 있습니다.');
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('accepts a 100MiB file and blocks larger or empty files before calling the API', async () => {
    apiRequest.mockClear();
    const allowed = new File(['pdf'], 'allowed.pdf', { type: 'application/pdf' });
    Object.defineProperty(allowed, 'size', { value: LAB_MEETING_MAX_FILE_BYTES });
    await uploadLabMeetingFile('folder-1', allowed);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith('/api/v1/lab-meetings/files', {
      method: 'POST',
      body: expect.any(FormData),
    });
    expect(apiRequest.mock.calls[0][1].body.get('file')).toBe(allowed);

    const oversized = new File(['pdf'], 'oversized.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: LAB_MEETING_MAX_FILE_BYTES + 1 });
    expect(() => uploadLabMeetingFile('folder-1', oversized)).toThrow('100MiB를 초과하는 파일은 업로드할 수 없습니다.');
    expect(() => uploadLabMeetingFile('folder-1', new File([], 'empty.pdf'))).toThrow('빈 파일은 업로드할 수 없습니다.');
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('moves an existing file by ID without downloading or uploading bytes', async () => {
    apiRequest.mockClear();
    await moveLabMeetingFile('file-1', 'folder-2');
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith('/api/v1/lab-meetings/files/file-1', {
      method: 'PATCH', body: JSON.stringify({ folderId: 'folder-2' }),
    });
  });
});
