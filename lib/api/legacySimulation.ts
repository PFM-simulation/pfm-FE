const LEGACY_BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

export interface LegacySimulationRunResult {
  taskId: string;
}

export type LegacySimulationRequestBody = Record<string, unknown>;

function getLegacyBackendBaseUrl() {
  if (!LEGACY_BACKEND_URL) {
    throw new Error('NEXT_PUBLIC_BACKEND_URL is not configured.');
  }

  return LEGACY_BACKEND_URL.replace(/\/$/, '');
}

export async function runLegacySimulation(
  body: LegacySimulationRequestBody,
): Promise<LegacySimulationRunResult> {
  const res = await fetch(`${getLegacyBackendBaseUrl()}/api/run-simulation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Server responded with status: ${res.status}`);
  }

  const data = await res.json() as { task_id?: unknown; taskId?: unknown };
  const taskId = typeof data.task_id === 'string'
    ? data.task_id
    : typeof data.taskId === 'string'
      ? data.taskId
      : null;

  if (!taskId) {
    throw new Error('Legacy simulation response did not include a task id.');
  }

  return { taskId };
}

export function createLegacySimulationStatusWebSocketUrl(taskId: string) {
  const wsBaseUrl = getLegacyBackendBaseUrl().replace(/^http/i, 'ws');
  return `${wsBaseUrl}/api/ws/status/${encodeURIComponent(taskId)}`;
}
