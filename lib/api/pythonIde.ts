import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';

export interface PythonIdeWorkspace {
  workspaceId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface PythonIdeFile {
  fileId: string;
  workspaceId: string;
  path: string;
  content: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

const base = '/api/v1/ide/workspaces';

export const pythonIdeApi = {
  listWorkspaces: () => apiRequest<{ items: PythonIdeWorkspace[] }>(base),
  createWorkspace: (name: string) => apiRequest<PythonIdeWorkspace>(base, {
    method: 'POST', body: JSON.stringify({ name }),
  }),
  deleteWorkspace: (workspaceId: string) => apiRequest<void>(`${base}/${encodePathSegment(workspaceId)}`, {
    method: 'DELETE',
  }),
  listFiles: (workspaceId: string) => apiRequest<{ items: PythonIdeFile[] }>(
    `${base}/${encodePathSegment(workspaceId)}/files`,
  ),
  createFile: (workspaceId: string, path: string) => apiRequest<PythonIdeFile>(
    `${base}/${encodePathSegment(workspaceId)}/files`, {
      method: 'POST', body: JSON.stringify({ path, content: '' }),
    },
  ),
  saveFile: (workspaceId: string, file: PythonIdeFile, content: string) => apiRequest<PythonIdeFile>(
    `${base}/${encodePathSegment(workspaceId)}/files/${encodePathSegment(file.fileId)}`, {
      method: 'PUT', body: JSON.stringify({ content, expectedRevision: file.revision }),
    },
  ),
  deleteFile: (workspaceId: string, fileId: string) => apiRequest<void>(
    `${base}/${encodePathSegment(workspaceId)}/files/${encodePathSegment(fileId)}`, {
      method: 'DELETE',
    },
  ),
};
