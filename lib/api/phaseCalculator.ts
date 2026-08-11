import type { ThermodynamicDatabaseCapabilitiesResponse } from './simulations';

export interface PhaseCalculatorDatabase {
  familyId: string;
  databaseId: string;
  minimumComponents: number;
  maximumComponents: number;
  requiredElements: string[];
  supportedElements: string[];
  phaseCatalog: string[];
  parameterElementSymbols: Record<string, string>;
}

export function createPhaseCalculatorDatabaseFromCapabilities(
  capabilities: ThermodynamicDatabaseCapabilitiesResponse,
): PhaseCalculatorDatabase {
  const nonAlloyComponents = new Set(['VA', '/-']);
  const supportedElements = capabilities.elements.filter(
    element => !nonAlloyComponents.has(element.trim().toUpperCase()),
  );

  return {
    familyId: `lab-tdb:${capabilities.tdbFile}`,
    databaseId: capabilities.tdbFile,
    minimumComponents: 2,
    maximumComponents: Math.max(2, supportedElements.length),
    requiredElements: [],
    supportedElements,
    phaseCatalog: capabilities.phases,
    parameterElementSymbols: supportedElements.some(
      element => element.trim().toUpperCase() === 'B',
    ) ? { B: 'BB' } : {},
  };
}

export interface PossiblePhaseSelectionRequest {
  database: string;
  phase_catalog: string[];
  alloy_system: string;
  composition: Record<string, number>;
  composition_basis: 'weight_percent';
}

export interface PossiblePhaseRequest extends PossiblePhaseSelectionRequest {
  database_content: string;
}

export interface PossiblePhaseItem {
  name: string;
  display_name: string;
}

export interface PossiblePhaseResponse {
  engine: 'pycalphad';
  database: string;
  alloy_system: string;
  components: string[];
  balance_component: string;
  composition_basis: 'weight_percent';
  composition_percent: Record<string, number>;
  possible_phases: PossiblePhaseItem[];
  temperature_range: {
    requested_minimum_c: number;
    requested_maximum_c: number;
    calculated_minimum_c: number;
    calculated_maximum_c: number;
    step_c: number;
    tdb_valid_minimum_c: number | null;
    tdb_valid_maximum_c_exclusive: number | null;
    limited_by_tdb: boolean;
  };
  database_repairs: string[];
  calculation_ms: number;
}

export function orderPossiblePhasesForLiquidMatrix(
  phases: PossiblePhaseItem[],
): PossiblePhaseItem[] {
  const liquidPhases = phases.filter(
    phase => phase.name.trim().toUpperCase().split(':', 1)[0] === 'LIQUID',
  );
  if (liquidPhases.length !== 1) {
    throw new Error('초기 matrix 상으로 사용할 LIQUID:L 상을 정확히 하나 찾을 수 있어야 합니다.');
  }

  const liquidPhase = liquidPhases[0];
  if (liquidPhase.name.trim().toUpperCase() !== 'LIQUID:L') {
    throw new Error('선택한 TDB의 liquid 상 이름이 시뮬레이터가 요구하는 LIQUID:L 형식이 아닙니다.');
  }
  return [liquidPhase, ...phases.filter(phase => phase !== liquidPhase)];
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
