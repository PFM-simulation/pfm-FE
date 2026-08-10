export interface LabHealthResponse extends Record<string, unknown> {
  status: string;
  service?: string;
  version?: string;
  environment?: string;
  timestamp?: string | number;
}

function isLabHealthResponse(value: unknown): value is LabHealthResponse {
  return (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).status === 'string'
  );
}

export async function getLabHealth(): Promise<LabHealthResponse> {
  const response = await fetch('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Health check failed with HTTP ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!isLabHealthResponse(payload)) {
    throw new Error('Health check did not return the expected JSON response.');
  }

  return payload;
}
