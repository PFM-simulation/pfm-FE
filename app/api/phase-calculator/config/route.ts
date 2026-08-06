import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

export function GET(): NextResponse {
  return NextResponse.json({
    engine: 'pycalphad',
    database: 'Al2022_GIGA_pycalphad.TXT',
    supported_elements: ['AL', 'CU', 'FE', 'MG', 'MN', 'NI', 'SI', 'ZN'],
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
