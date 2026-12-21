/** Elapsed seconds and absolute temperature. No implied rates or unit conversions. */
export type ThermalProfile = [number, number][];
export type ThermalRow = [string, string];
export const MAX_POINTS = 198;
export const controlledByProfile = new Set([
  'TSTART', 'COOLRATE', 'END_TIME', 'END_TEMPERATURE', 'TEMGRAD', 'LATENT_HEAT_SWITCH',
  'TEMGRADX', 'TEMGRADY', 'TEMGRADZ', 'DTTIME_MAX', 'TEMP_PROFILE_FORMAT', 'TEMP_PROFILE_UNIT',
]);

export function isThermalProfile(value: unknown): value is ThermalProfile {
  return Array.isArray(value) && value.length >= 2 && value.length <= MAX_POINTS
    && value.every((p, i) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
      && p[1] > 0 && p[1] <= 10000 && p[0] <= 1e9
      && (i === 0 ? p[0] === 0 : p[0] - value[i - 1][0] >= 1e-6 * (1 - 1e-8)));
}

export function profileField(profile?: ThermalProfile | null): { thermalProfile?: ThermalProfile | null } {
  if (profile === undefined) return {};
  return { thermalProfile: profile === null ? null : profile.map(([t, k]) => [t, k]) };
}

export function readRows(rows: ThermalRow[]): ThermalProfile | null {
  const decimal = /^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][+-]?\d+)?$/;
  const values = rows.map(row => row.map(raw => decimal.test(raw.trim())
    ? Number(raw.replace(/[dD]/, 'e')) : NaN));
  return isThermalProfile(values) ? values : null;
}

export function readThermalCsv(text: string): ThermalProfile | null {
  if (text.length > 32768) return null;
  const lines = text.trim().split(/\r?\n/);
  if (!/^time\s*,\s*temp$/i.test(lines.shift()?.trim() ?? '')) return null;
  return readRows(lines.map(line => line.split(',') as ThermalRow));
}

/** Only import one delimited table. Ignore all scalar assignments outside it. */
export function readChatProfile(text: string): ThermalProfile | null {
  if (text.length > 65536) return null;
  const parts = text.split(/^\s*TEMP_PROFILE_LIST_(BEGIN|END)\s*$/m);
  if (parts.length !== 5 || parts[1] !== 'BEGIN' || parts[3] !== 'END') return null;
  const points = readThermalCsv(parts[2]);
  const end = parts[0].match(/^END_TIME=([^\n]+)$/m);
  if (end && points && Number(end[1]) !== points[points.length - 1][0]) return null;
  return points;
}

export function toThermalCsv(points: ThermalProfile): string {
  return ['time,temp', ...points.map(point => point.join(','))].join('\n') + '\n';
}

export function asRows(profile: ThermalProfile): ThermalRow[] {
  return profile.map(([t, k]) => [String(t), String(k)]);
}
