export interface DirectTimestepInputParseResult {
  timestep: number | null;
  error: string | null;
}

export interface DirectTimestepInputMessages {
  min: string;
  rangePrefix: string;
  rangeSuffix: string;
  required: string;
}

const DEFAULT_DIRECT_TIMESTEP_MESSAGES: DirectTimestepInputMessages = {
  min: 'Enter an integer timestep of 0 or greater.',
  rangePrefix: 'Enter an integer timestep between 0 and',
  rangeSuffix: 'inclusive.',
  required: 'Enter a timestep to move to.',
};

export function getDirectTimestepInputHint(
  maxTimestep: number | null,
  messages: DirectTimestepInputMessages = DEFAULT_DIRECT_TIMESTEP_MESSAGES,
): string {
  return maxTimestep === null
    ? messages.min
    : `${messages.rangePrefix} ${maxTimestep} ${messages.rangeSuffix}`;
}

export function getDirectTimestepMax(lastTimestep: number | null): number | null {
  if (lastTimestep === null || !Number.isFinite(lastTimestep)) return null;

  return Math.max(0, Math.floor(lastTimestep));
}

export function parseDirectTimestepInput(
  value: string,
  maxTimestep: number | null,
  messages: DirectTimestepInputMessages = DEFAULT_DIRECT_TIMESTEP_MESSAGES,
): DirectTimestepInputParseResult {
  const trimmedValue = value.trim();
  const hint = getDirectTimestepInputHint(maxTimestep, messages);

  if (trimmedValue === '') {
    return {
      timestep: null,
      error: messages.required,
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
