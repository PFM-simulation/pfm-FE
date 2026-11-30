import { apiRequest } from '@/lib/apiClient';

export interface IdeConnectionDto {
  configured: boolean;
  revision: number;
  targetHost: string;
  targetUsername: string;
  startDirectory: string;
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

export function saveIdeConnection(profile: Omit<IdeConnectionDto, 'configured'>): Promise<IdeConnectionDto> {
  return apiRequest<IdeConnectionDto>(`${basePath}/connection`, {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export function attemptIdeConnection(password: string): Promise<IdeConnectionAttemptDto> {
  return apiRequest<IdeConnectionAttemptDto>(`${basePath}/connection-attempts`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}
