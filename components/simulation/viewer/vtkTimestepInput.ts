export interface DirectTimestepInputParseResult {
  timestep: number | null;
  error: string | null;
}

export function getDirectTimestepInputHint(maxTimestep: number | null): string {
  return maxTimestep === null
    ? '0 이상의 정수 timestep을 입력하세요.'
    : `0부터 ${maxTimestep} 사이의 정수 timestep을 입력하세요.`;
}

export function getDirectTimestepMax(lastTimestep: number | null): number | null {
  if (lastTimestep === null || !Number.isFinite(lastTimestep)) return null;

  return Math.max(0, Math.floor(lastTimestep));
}

export function parseDirectTimestepInput(
  value: string,
  maxTimestep: number | null,
): DirectTimestepInputParseResult {
  const trimmedValue = value.trim();
  const hint = getDirectTimestepInputHint(maxTimestep);

  if (trimmedValue === '') {
    return {
      timestep: null,
      error: '이동할 timestep 정수를 입력하세요.',
    };
  }

  const parsedTimestep = Number(trimmedValue);
  if (!Number.isInteger(parsedTimestep) || parsedTimestep < 0) {
    return {
      timestep: null,
      error: hint,
    };
  }

  if (maxTimestep !== null && parsedTimestep > maxTimestep) {
    return {
      timestep: null,
      error: hint,
    };
  }

  return {
    timestep: parsedTimestep,
    error: null,
  };
}
