import 'server-only';
import type { QualityReferenceRequest, QualityReference } from '@/lib/api/qualityThermodynamics';

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export interface PossiblePhaseRequest {
  database: string;
  phase_catalog: string[];
  alloy_system: string;
  composition: Record<string, number>;
  composition_basis: 'weight_percent';
  database_content: string;
}

export interface PossiblePhaseItem {
  name: string;
  display_name: string;
}

export interface PossiblePhaseResponse {
  engine: 'pycalphad';
  database: string;
  alloy_system: string;
  components: string[];
  balance_component: string;
  composition_basis: 'weight_percent';
  composition_percent: Record<string, number>;
  possible_phases: PossiblePhaseItem[];
  temperature_range: {
    requested_minimum_c: number;
    requested_maximum_c: number;
    calculated_minimum_c: number;
    calculated_maximum_c: number;
    step_c: number;
    tdb_valid_minimum_c: number | null;
    tdb_valid_maximum_c_exclusive: number | null;
    limited_by_tdb: boolean;
  };
  database_repairs: string[];
  calculation_ms: number;
}

interface PhaseCalculatorCliResult {
  ok: boolean;
  data?: PossiblePhaseResponse;
  error?: {
    code: string;
    message: string;
  };
}

export class PhaseCalculatorProcessError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'PhaseCalculatorProcessError';
  }
}

const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const CALCULATION_TIMEOUT_MS = 120_000;

function resolvePythonExecutable(projectRoot: string): string {
  const configured = process.env.PFM_PHASE_CALCULATOR_PYTHON?.trim();
  if (configured) return configured;

  const venvRoot = path.join(projectRoot, '.phase-calculator-venv');
  const bundledVenvPythonCandidates = process.platform === 'win32'
    ? [
        path.join(venvRoot, 'Scripts', 'python.exe'),
        path.join(venvRoot, 'python.exe'),
      ]
    : [path.join(venvRoot, 'bin', 'python')];
  const bundledVenvPython = bundledVenvPythonCandidates.find(existsSync);
  return bundledVenvPython ?? (process.platform === 'win32' ? 'python' : 'python3');
}

export function runPossiblePhaseCalculation(payload: PossiblePhaseRequest): Promise<PossiblePhaseResponse> {
  return runPhaseCalculation<PossiblePhaseResponse>(payload);
}

export function runQualityReferenceCalculation(payload: QualityReferenceRequest): Promise<QualityReference> {
  return runPhaseCalculation<QualityReference>(payload);
}

function runPhaseCalculation<T>(payload: PossiblePhaseRequest | QualityReferenceRequest): Promise<T> {
  const projectRoot = process.cwd();
  const scriptPath = path.join(projectRoot, 'phase-calculator', 'cli.py');
  const pythonExecutable = resolvePythonExecutable(projectRoot);

  return new Promise((resolve, reject) => {
    const child = spawn(pythonExecutable, [scriptPath], {
      cwd: projectRoot,
      env: process.env,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let outputTooLarge = false;

    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new PhaseCalculatorProcessError(
        '가능한 상 계산 시간이 초과되었습니다.',
        'PHASE_CALCULATION_TIMEOUT',
        504,
      ));
    }, CALCULATION_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      if (stdout.length + chunk.length > MAX_OUTPUT_BYTES) {
        outputTooLarge = true;
        child.kill('SIGKILL');
        return;
      }
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk;
    });
    child.on('error', (error) => {
      clearTimeout(timeout);
      const setupHint = error.message.includes('ENOENT')
        ? ' 프로젝트 루트에서 npm run setup:phase-calculator를 실행해 주세요.'
        : '';
      reject(new PhaseCalculatorProcessError(
        `PyCalphad 실행 환경을 시작할 수 없습니다: ${error.message}.${setupHint}`,
        'PHASE_CALCULATION_UNAVAILABLE',
        503,
      ));
    });
    child.on('close', () => {
      clearTimeout(timeout);
      if (outputTooLarge) {
        reject(new PhaseCalculatorProcessError(
          'PyCalphad 계산 응답이 허용 크기를 초과했습니다.',
          'PHASE_CALCULATION_OUTPUT_TOO_LARGE',
          502,
        ));
        return;
      }

      let result: PhaseCalculatorCliResult;
      try {
        result = JSON.parse(stdout.trim()) as PhaseCalculatorCliResult;
      } catch {
        reject(new PhaseCalculatorProcessError(
          `PyCalphad 계산 응답을 해석할 수 없습니다.${stderr.trim() ? ` ${stderr.trim()}` : ''}`,
          'PHASE_CALCULATION_INVALID_RESPONSE',
          502,
        ));
        return;
      }

      if (!result.ok || !result.data) {
        const errorCode = result.error?.code ?? 'PHASE_CALCULATION_UNAVAILABLE';
        reject(new PhaseCalculatorProcessError(
          result.error?.message ?? '가능한 상 계산에 실패했습니다.',
          errorCode,
          errorCode === 'INVALID_PHASE_CALCULATION' ? 400 : 503,
        ));
        return;
      }
      resolve(result.data as unknown as T);
    });

    child.stdin.end(JSON.stringify(payload));
  });
}
