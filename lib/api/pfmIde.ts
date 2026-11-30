import { apiRequest } from '@/lib/apiClient';

export interface IdeConnectionDto {
  configured: boolean;
  revision: number;
  targetHost: string;
  targetUsername: string;
  startDirectory: string;
  trustedHostFingerprint: string | null;
}

export type IdeConnectionSettingsDto = Pick<IdeConnectionDto, 'revision' | 'targetHost' | 'targetUsername' | 'startDirectory'>;

export interface IdeHostKeyDto {
  host: string;
  publicKey: string;
  fingerprint: string;
  trusted: boolean;
}

export interface IdeConnectionAttemptDto {
  connected: boolean;
  targetHost: string;
  targetUsername: string;
}

const basePath = '/api/v1/ide';

export function getIdeConnection(): Promise<IdeConnectionDto> {
  return apiRequest<IdeConnectionDto>(`${basePath}/connection`);
}

export function saveIdeConnection(profile: IdeConnectionSettingsDto): Promise<IdeConnectionDto> {
  return apiRequest<IdeConnectionDto>(`${basePath}/connection`, {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export function getIdeHostKey(): Promise<IdeHostKeyDto> {
  return apiRequest<IdeHostKeyDto>(`${basePath}/host-key`);
}

export function trustIdeHostKey(revision: number, publicKey: string): Promise<IdeConnectionDto> {
  return apiRequest<IdeConnectionDto>(`${basePath}/host-key`, {
    method: 'PUT', body: JSON.stringify({ revision, publicKey }),
  });
}

export function attemptIdeConnection(password: string): Promise<IdeConnectionAttemptDto> {
  return apiRequest<IdeConnectionAttemptDto>(`${basePath}/connection-attempts`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export interface IdeSessionDto {
  sessionId: string;
  rootDirectory: string;
}

export interface IdeEntryDto {
  name: string;
  path: string;
  isDirectory: boolean;
}

export interface IdeFileDto {
  path: string;
  content: string;
  revision: string;
}

export interface IdeCommandDto {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
}

const sessionHeaders = (sessionId: string) => ({ 'X-Ide-Session': sessionId });

export function createIdeSession(password: string): Promise<IdeSessionDto> {
  return apiRequest<IdeSessionDto>(`${basePath}/sessions`, {
    method: 'POST', body: JSON.stringify({ password }),
  });
}

export function closeIdeSession(sessionId: string): Promise<void> {
  return apiRequest<void>(`${basePath}/sessions/current`, {
    method: 'DELETE', headers: sessionHeaders(sessionId),
  });
}

export function listIdeEntries(sessionId: string, path: string): Promise<{ entries: IdeEntryDto[] }> {
  return apiRequest<{ entries: IdeEntryDto[] }>(`${basePath}/entries?path=${encodeURIComponent(path)}`, {
    headers: sessionHeaders(sessionId),
  });
}

export function readIdeFile(sessionId: string, path: string): Promise<IdeFileDto> {
  return apiRequest<IdeFileDto>(`${basePath}/file?path=${encodeURIComponent(path)}`, {
    headers: sessionHeaders(sessionId),
  });
}

export function saveIdeFile(sessionId: string, file: IdeFileDto): Promise<IdeFileDto> {
  return apiRequest<IdeFileDto>(`${basePath}/file`, {
    method: 'PUT', headers: sessionHeaders(sessionId), body: JSON.stringify(file),
  });
}

export function uploadIdeFile(sessionId: string, path: string, content: string): Promise<IdeFileDto> {
  return apiRequest<IdeFileDto>(`${basePath}/file`, {
    method: 'POST', headers: sessionHeaders(sessionId), body: JSON.stringify({ path, content }),
  });
}

export function runIdeCommand(sessionId: string, command: string): Promise<IdeCommandDto> {
  return apiRequest<IdeCommandDto>(`${basePath}/commands`, {
    method: 'POST', headers: sessionHeaders(sessionId), body: JSON.stringify({ command }),
    timeoutMs: 125000,
  });
}
