import {
  sanitizeLabSimulationParameterValues,
} from '@/lib/api/labSimulationParameterCatalog';
import type { UpdateSimulationBody } from '@/lib/api/simulations';

import type { EditableSimulationParameters } from './workflowTypes';

export {
  normalizeLabSimulationParameterValues,
} from '@/lib/api/labSimulationParameterCatalog';

export function createManualSimulationParameterDraft(): EditableSimulationParameters {
  return { values: {} };
}

export function buildUpdateSimulationBody(
  params: EditableSimulationParameters,
): UpdateSimulationBody {
  return {
    parameters: sanitizeLabSimulationParameterValues(params.values),
  };
}
