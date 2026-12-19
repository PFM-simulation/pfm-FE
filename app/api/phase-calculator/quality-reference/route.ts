import { NextRequest, NextResponse } from 'next/server';
import type { QualityReferenceRequest } from '@/lib/api/qualityThermodynamics';

import {
  PhaseCalculatorProcessError,
  runQualityReferenceCalculation,
} from '@/lib/server/phaseCalculatorProcess';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_REQUEST_BYTES = 512 * 1024;

function shouldUseVercelPythonRuntime(): boolean {
  return process.env.VERCEL === '1' || typeof process.env.VERCEL_ENV === 'string';
}

async function forwardToVercelPythonRuntime(
  request: NextRequest,
  rawBody: string,
): Promise<NextResponse> {
  const runtimeUrl = new URL('/api/phase_calculator', request.url);
  const response = await fetch(runtimeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: rawBody,
    cache: 'no-store',
  });
  return new NextResponse(await response.text(), {
    status: response.status,
    headers: {
      'Content-Type': response.headers.get('Content-Type') ?? 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: { code: 'REQUEST_TOO_LARGE', message: '계산 요청이 허용 크기를 초과했습니다.' } },
        { status: 413 },
      );
    }

    const payload = JSON.parse(rawBody) as QualityReferenceRequest;
    if (!payload || payload.mode !== 'quality_reference') return NextResponse.json({ error: { code: 'INVALID_REQUEST', message: '실행 입력 기반 참조 계산 요청이 필요합니다.' } }, { status: 400 });
    if (shouldUseVercelPythonRuntime()) {
      return await forwardToVercelPythonRuntime(request, rawBody);
    }
    const result = await runQualityReferenceCalculation(payload);
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: { code: 'INVALID_JSON', message: '올바른 JSON 요청이 아닙니다.' } },
        { status: 400 },
      );
    }
    if (error instanceof PhaseCalculatorProcessError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: { code: 'PHASE_CALCULATION_UNAVAILABLE', message: '가능한 상 계산을 실행할 수 없습니다.' } },
      { status: 503 },
    );
  }
}
