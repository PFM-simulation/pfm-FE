// Ported from _validate_parameters (does not block generation, just reports).
import { state } from './state.js';

export function validateParameters() {
  const errors = [];
  const warnings = [];
  try {
    const imori = parseInt(state.imori, 10);
    const jmori = parseInt(state.jmori, 10);
    const kmori = parseInt(state.kmori, 10);
    const npx = parseInt(state.npx, 10);
    const npy = parseInt(state.npy, 10);
    const npz = parseInt(state.npz, 10);
    if ([imori, jmori, kmori, npx, npy, npz].some(v => Number.isNaN(v))) {
      throw new Error('Invalid numeric value in domain/partition fields');
    }
    if (imori % npx !== 0) errors.push(`NPX (${npx}) must divide IMORI (${imori})`);
    if (jmori % npy !== 0) errors.push(`NPY (${npy}) must divide JMORI (${jmori})`);
    if (kmori % npz !== 0) errors.push(`NPZ (${npz}) must divide KMORI (${kmori})`);
    if (imori < 10 || kmori < 10) warnings.push('Very small domain size may cause numerical issues');

    const tifactor = parseFloat(state.tifactor);
    if (Number.isNaN(tifactor)) throw new Error('Invalid numeric value: TIFACTOR');
    if (tifactor <= 0 || tifactor >= 1) errors.push('TIFACTOR must be between 0 and 1');

    const termFrac = parseFloat(state.terminationMatrixFraction);
    if (Number.isNaN(termFrac)) throw new Error('Invalid numeric value: TERMINATION_MATRIX_FRACTION');
    if (termFrac <= 0 || termFrac >= 1) errors.push('TERMINATION_MATRIX_FRACTION must be between 0 and 1');

    const critdfFactor = parseFloat(state.heteroNuclCritdfFactor);
    if (Number.isNaN(critdfFactor)) throw new Error('Invalid numeric value: HETERO_NUCL_CRITDF_FACTOR');
    if (critdfFactor < 0 || critdfFactor > 1) errors.push('HETERO_NUCL_CRITDF_FACTOR must be between 0 and 1');

    const widthint = parseFloat(state.widthint);
    if (Number.isNaN(widthint)) throw new Error('Invalid numeric value: WIDTHINT');
    if (widthint < 2) warnings.push('Interface width < 2 may cause numerical instability');
  } catch (e) {
    errors.length = 0;
    errors.push(`Invalid numeric value: ${e.message}`);
  }
  return { errors, warnings };
}
