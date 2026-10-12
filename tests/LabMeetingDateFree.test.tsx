import { describe, expect, it, vi } from 'vitest';
import { createLabMeetingFolder, listLabMeetingFiles, uploadLabMeetingFile } from '@/lib/api/labMeetings';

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
});
