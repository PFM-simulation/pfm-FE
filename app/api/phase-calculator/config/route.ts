import { NextResponse } from 'next/server';

import {
  DEFAULT_PHASE_CALCULATOR_DATABASE,
  getPhaseCalculatorDatabase,
  PHASE_CALCULATOR_DATABASES,
} from '@/lib/api/phaseCalculator';

export const dynamic = 'force-static';

export function GET(): NextResponse {
  const defaultDatabase = getPhaseCalculatorDatabase(DEFAULT_PHASE_CALCULATOR_DATABASE)!;
  return NextResponse.json({
    engine: 'pycalphad',
    default_database: DEFAULT_PHASE_CALCULATOR_DATABASE,
    databases: PHASE_CALCULATOR_DATABASES.map(database => ({
      family_id: database.familyId,
      database_id: database.databaseId,
      minimum_components: database.minimumComponents,
      maximum_components: database.maximumComponents,
      required_elements: database.requiredElements,
      supported_elements: database.supportedElements,
      phase_catalog: database.phaseCatalog,
      parameter_element_symbols: database.parameterElementSymbols,
    })),
    database: defaultDatabase.databaseId,
    supported_elements: defaultDatabase.supportedElements,
    automatic_components: ['VA'],
    composition_bases: [
      { id: 'weight_percent', label: 'wt%' },
      { id: 'mole_percent', label: 'at%' },
    ],
    temperature: { unit: 'degC', default: 25, minimum: 25, maximum: 2000 },
    pressure_pa: 101325,
    examples: [
      {
        label: 'Al-7Si · 600 °C',
        alloy_system: 'Al-Si',
        composition: 'Si 7',
        composition_basis: 'weight_percent',
        temperature_c: 600,
      },
      {
        label: 'Al-4.5Cu-1.5Mg · 500 °C',
        alloy_system: 'Al-Cu-Mg',
        composition: 'Cu 4.5, Mg 1.5',
        composition_basis: 'weight_percent',
        temperature_c: 500,
      },
    ],
  });
}
