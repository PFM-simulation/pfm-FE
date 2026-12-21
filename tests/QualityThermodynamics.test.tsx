import { expect, it } from 'vitest';
import { validateQualityReference, type QualityReference } from '@/lib/api/qualityThermodynamics';

const reference: QualityReference = {
  engine: 'pycalphad+scheil', database: 'example.TDB', inputSha256: 'a'.repeat(64), tdbSha256: 'b'.repeat(64), compositionPercent: { AL: 93, SI: 7 }, compositionBasis: 'weight_percent',
  equilibriumPhases: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'], temperatureRange: {}, databaseRepairs: [],
  scheil: { expectedPhases: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'], phaseOrder: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'],
    onsetGroups: [{ temperatureK: 900, phases: ['FCC_A1:A'] }, { temperatureK: 850, phases: ['DIAMOND_A4:A'] }], adaptive: true, converged: true, stepK: 5, liquidStopFraction: .0001, phaseDetectionFraction: .000001, startTemperatureK: 1000, endTemperatureK: 849 },
};

it('rejects altered input hashes, inconsistent ordering and non-converged responses', () => {
  const validate = (value: unknown) => validateQualityReference(value, reference.database, reference.inputSha256, reference.tdbSha256);
  expect(validate(reference)).toEqual(reference);
  expect(() => validate({ ...reference, inputSha256: 'bad' })).toThrow();
  expect(() => validate({ ...reference, scheil: { ...reference.scheil, converged: false } })).toThrow();
  expect(() => validate({ ...reference, scheil: { ...reference.scheil, phaseOrder: [...reference.scheil.phaseOrder].reverse() } })).toThrow();
});
