import { expect, it } from 'vitest';
import { createParameterProfileDocument } from '@/components/pages/simulation/simulation2/parameterProfile';

const parameter = (inputName: string, value: string) => ({ inputName, value, actualInputName: inputName, parameterName: inputName, parameterLabel: inputName, occurrence: 1 });
const parameters = [parameter('AB1', 'NI'), parameter('AB2', 'CR'), parameter('WF2', '0.19'),
  parameter('PH1', 'LIQUID:L'), parameter('PH2', 'FCC_A1'), parameter('MATRIX', 'PH1'),
  parameter('IMORI', '500'), parameter('JMORI', '1'), parameter('KMORI', '500'), parameter('COOLRATE', '-1000.0D0'),
  parameter('NPZ', '50'), parameter('PERF_MONITOR', '1'), parameter('OUTPUT_VTK', '1'), parameter('DIFFUSIVITY_FNAME', 'secret/path'), parameter('UNKNOWN', 'omit')];

it.each(['ko', 'en'] as const)('summarizes physical conditions in %s, not the runtime inventory', language => {
  const result = createParameterProfileDocument({ language, parameters, alloyType: 'nickel', inputTemplate: 'private-template', thermodynamicDatabase: 'private-file' });
  expect(result.markdown).toContain(language === 'ko' ? '합금계' : 'Alloy System');
  expect(result.markdown).toContain(language === 'ko' ? '냉각 속도' : 'Cooling rate');
  expect(result.markdown).toContain('NI, CR');
  expect(result.markdown).toContain('500 × 1 × 500 (2D: X-Z)');
  expect(result.markdown).toContain('-1000.0D0');
  expect(result.markdown).not.toMatch(/NPZ|PERF_MONITOR|OUTPUT_VTK|secret\/path|UNKNOWN|private-template|private-file/);
  expect(result.configuredParameterCount).toBe(10);
});

it('does not invent example values when inputs are missing', () => {
  const result = createParameterProfileDocument({ language: 'en', parameters: [], alloyType: null, inputTemplate: null, thermodynamicDatabase: null });
  expect(result.markdown).not.toContain('54 wt%');
  expect(result.sectionCount).toBe(0);
});
