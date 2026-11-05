import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';

export interface InterfaceOverlaySpec {
  baseField: string;
  interfaceField: string;
  threshold: number;
}

export function parseInterfaceOverlay(expression: string, fields: string[]): InterfaceOverlaySpec | null {
  const match = /^interface\(\s*(iP1|iPH1)\s*,\s*(rP2)\s*,\s*([\d.eE+-]+)\s*\)$/i.exec(expression.trim());
  if (!match) return null;
  const baseField = fields.find(field => field.toLowerCase() === match[1].toLowerCase());
  const interfaceField = fields.find(field => field.toLowerCase() === match[2].toLowerCase());
  const threshold = Number(match[3]);
  if (!baseField || !interfaceField || !Number.isFinite(threshold) || threshold < 0 || threshold > 0.5) return null;
  return { baseField, interfaceField, threshold };
}

export function interfaceOverlayExpression(base: string, threshold: number): string {
  return `interface(${base},rP2,${threshold})`;
}

// Categorical IDs have stable colors across timesteps. They are not fractions
// and must not be interpolated through a continuously rescaled phase legend.
const ID_PALETTE: [number, number, number][] = [
    [224, 230, 236], [242, 171, 80], [104, 166, 205],
    [167, 196, 139], [186, 153, 198], [223, 156, 160],
];
export function interfaceIdColor(id: number): [number, number, number] {
  if (id >= 1 && id <= ID_PALETTE.length) return ID_PALETTE[id - 1];
  const hue = ((id * 0.61803398875) % 1 + 1) % 1;
  return [0, 1 / 3, 2 / 3].map(offset => Math.round(160 + 65 * Math.cos(2 * Math.PI * (hue + offset)))) as [number, number, number];
}

export function buildInterfaceOverlayModel(
  base: VtkRectilinearPointCloud,
  mask: VtkRectilinearPointCloud,
  spec: InterfaceOverlaySpec,
): VtkRectilinearPointCloud {
  if (!Number.isFinite(spec.threshold) || spec.threshold < 0 || spec.threshold > 0.5) {
    throw new Error('Enter an rP2 threshold from 0 to 0.5.');
  }
  if (!base.scalars || !mask.scalars || base.scalarName !== spec.baseField || mask.scalarName !== spec.interfaceField) {
    throw new Error('Load the selected ID field and rP2 to show interfaces.');
  }
  if (base.pointCount !== mask.pointCount || base.dataMode !== mask.dataMode
    || base.gridIndices.length !== mask.gridIndices.length || base.points.length !== mask.points.length
    || base.scalars.length !== base.pointCount || mask.scalars.length !== base.pointCount) {
    throw new Error('The ID and rP2 fields must use the same grid and data association.');
  }
  if (JSON.stringify(base.physicalTime) !== JSON.stringify(mask.physicalTime)) {
    throw new Error('Load the ID and rP2 fields at the same physical time.');
  }
  for (let i = 0; i < base.points.length; i++) {
    if (base.gridIndices[i] !== mask.gridIndices[i] || base.points[i] !== mask.points[i]) {
      throw new Error('The ID and rP2 field coordinates must match.');
    }
  }
  const colors = new Uint8Array(base.pointCount * 4);
  const ids = new Set<number>();
  const idColors = new Map<number, [number, number, number]>();
  let maskedPointCount = 0;
  for (let i = 0; i < base.pointCount; i++) {
    const id = base.scalars[i];
    const value = mask.scalars[i];
    if (!Number.isFinite(id) || !Number.isInteger(id) || !Number.isFinite(value)) {
      throw new Error('Check the ID and rP2 arrays for invalid values before showing interfaces.');
    }
    ids.add(id);
    const black = value > spec.threshold;
    if (black) maskedPointCount++;
    let rgb = idColors.get(id);
    if (!rgb) { rgb = interfaceIdColor(id); idColors.set(id, rgb); }
    colors[i * 4] = black ? 0 : rgb[0];
    colors[i * 4 + 1] = black ? 0 : rgb[1];
    colors[i * 4 + 2] = black ? 0 : rgb[2];
    colors[i * 4 + 3] = 255;
  }
  return { ...base, displayColors: colors,
    interfaceOverlay: { ...spec, ids: [...ids].sort((a, b) => a - b), maskedPointCount },
    scalarArrays: [...base.scalarArrays.filter(a => a.name !== mask.scalarName), ...mask.scalarArrays.filter(a => a.name === mask.scalarName)],
  };
}
