import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

export function GET(): NextResponse {
  return NextResponse.json({
    engine: 'pycalphad',
    metadata_source: 'backend_tdb_json',
    automatic_components: ['VA', '/-'],
    composition_bases: [
      { id: 'weight_percent', label: 'wt%' },
      { id: 'mole_percent', label: 'at%' },
    ],
    temperature: { unit: 'degC', default: 25, minimum: 25, maximum: 2000 },
    possible_phase_scan: {
      unit: 'degC',
      requested_minimum: 300,
      requested_maximum: 3000,
      step: 25,
      extrapolate_tdb_models: false,
      validity_policy: 'common_candidate_phase_interval',
    },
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
