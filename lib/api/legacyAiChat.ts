export interface LegacyAiChatResponse {
  simulation_type?: string;
  params?: unknown;
  reasoning: string | null;
  [key: string]: unknown;
}

export async function askLegacySimulationAssistant(
  message: string,
): Promise<LegacyAiChatResponse> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });

  if (!res.ok) {
    throw new Error('AI Server Error');
  }

  const data = await res.json() as Omit<LegacyAiChatResponse, 'reasoning'> & {
    reasoning?: unknown;
  };

  return {
    ...data,
    reasoning: typeof data.reasoning === 'string' ? data.reasoning : null,
  };
}
