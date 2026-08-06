export const PYCALPHAD_SUPPORTED_ELEMENTS = [
  'Al',
  'Cu',
  'Fe',
  'Mg',
  'Mn',
  'Ni',
  'Si',
  'Zn',
] as const;

export interface PossiblePhaseRequest {
  alloy_system: string;
  composition: Record<string, number>;
  composition_basis: 'weight_percent';
}

export interface PossiblePhaseItem {
  name: string;
  display_name: string;
}

export interface PossiblePhaseResponse {
  engine: 'pycalphad';
  alloy_system: string;
  components: string[];
  balance_component: string;
  composition_basis: 'weight_percent';
  composition_percent: Record<string, number>;
  possible_phases: PossiblePhaseItem[];
  calculation_ms: number;
}

export async function calculatePossiblePhases(
  payload: PossiblePhaseRequest,
): Promise<PossiblePhaseResponse> {
  const response = await fetch('/api/phase-calculator/possible-phases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null) as PossiblePhaseResponse | {
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    const message = body && 'error' in body
      ? body.error?.message
      : null;
    throw new Error(message || '가능한 상 계산에 실패했습니다.');
  }
  return body as PossiblePhaseResponse;
}
