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

export interface PossiblePhaseTemperatureRange {
  requested_minimum_c: number;
  requested_maximum_c: number;
  calculated_minimum_c: number;
  calculated_maximum_c: number;
  step_c: number;
  tdb_valid_minimum_c: number | null;
  tdb_valid_maximum_c_exclusive: number | null;
  limited_by_tdb: boolean;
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
  temperature_range: PossiblePhaseTemperatureRange;
  database_repairs: string[];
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
