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

it('keeps stored component/phase counts and zero values without promoting inactive template placeholders', () => {
  const stored = [parameter('NABT', '2'), parameter('NPHAT', '3'), parameter('AB1', 'AL'), parameter('AB2', 'FE'),
    { ...parameter('AB3', 'FE'), value: null }, { ...parameter('AB4', 'MN'), value: null }, parameter('WF2', '0.016'),
    parameter('PH1', 'LIQUID:L'), parameter('PH2', 'FCC_A1'), parameter('PH3', 'AL13FE4'),
    { ...parameter('PH4', 'ALMNSI_ALPHA'), value: null }, { ...parameter('PH5', 'ALFESI_T6'), value: null },
    parameter('EPSK2', '0'), { ...parameter('EPS4', '0.03'), value: null }];
  const defaults = new Map([['AB3', 'FE'], ['AB4', 'MN'], ['PH4', 'ALMNSI_ALPHA'], ['PH5', 'ALFESI_T6'], ['EPSK2', '0.2'], ['EPS4', '0.03']]);
  const result = createParameterProfileDocument({ language: 'ko', parameters: stored, parameterDefaults: defaults,
    alloyType: 'aluminum', inputTemplate: 'test', thermodynamicDatabase: null });
  expect(result.markdown).toContain('(2) AL, FE');
  expect(result.markdown).toContain('(3) LIQUID:L, FCC_A1, AL13FE4');
  expect(result.markdown).toContain('EPSK2');
  expect(result.markdown).toContain('`0`');
  expect(result.markdown).not.toMatch(/ALMNSI_ALPHA|ALFESI_T6|0\.03|0\.2/);
});

it('does not report explicitly inactive non-null component/phase slots as active conditions', () => {
  const result = createParameterProfileDocument({ language: 'en', alloyType: 'aluminum', inputTemplate: 'case', thermodynamicDatabase: null,
    parameters: [parameter('NABT', '2'), parameter('NPHAT', '1'), parameter('AB1', 'AL'), parameter('AB2', 'FE'),
      parameter('AB3', 'MN'), parameter('WF3', '0.3'), parameter('PH1', 'LIQUID:L'), parameter('PH2', 'FCC_A1'), parameter('NG2', '999')] });
  expect(result.markdown).toContain('(2) AL, FE');
  expect(result.markdown).toContain('(1) LIQUID:L');
  expect(result.markdown).not.toMatch(/MN|0\.3|FCC_A1|999/);
});

it.each(['ko', 'en'] as const)('shows saved spatial controls and orientation semantics in %s', language => {
  const result = createParameterProfileDocument({ language, alloyType: 'aluminum', inputTemplate: 'test', thermodynamicDatabase: null,
    parameters: [parameter('PH1', 'LIQUID:L'), parameter('PH2', 'FCC_A1'), parameter('PRIMARY', 'PH2'),
      parameter('NG2', '20'), parameter('CYCLE2', '1'), parameter('IWALL', '0'),
      parameter('INUCL1', '0'), parameter('JNUCL1', '1'), parameter('KNUCL1', '2')],
  });
  expect(result.markdown).toContain(language === 'ko' ? 'PRIMARY 상' : 'Primary phase');
  expect(result.markdown).toContain(language === 'ko' ? '결정방향 수' : 'Grain orientation counts');
  expect(result.markdown).toContain(language === 'ko' ? '배향 반복 수' : 'Orientation repetitions');
  expect(result.markdown).toContain(language === 'ko' ? '핵생성 위치 제약 \\(X\\)' : 'Nucleation position constraint \\(X\\)');
  expect(result.markdown).toContain('INUCL1');
  expect(result.markdown).toContain('JNUCL1');
  expect(result.markdown).toContain('KNUCL1');
  expect(result.markdown).not.toMatch(/\*\*결정립 수|\*\*Grain counts|핵생성 주기 수/);
  expect(result.configuredParameterCount).toBe(9);
});
