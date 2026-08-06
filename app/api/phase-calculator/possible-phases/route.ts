import { NextRequest, NextResponse } from 'next/server';

import {
  PhaseCalculatorProcessError,
  runPossiblePhaseCalculation,
  type PossiblePhaseRequest,
} from '@/lib/server/phaseCalculatorProcess';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUEST_BYTES = 16 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: { code: 'REQUEST_TOO_LARGE', message: '계산 요청이 허용 크기를 초과했습니다.' } },
        { status: 413 },
      );
    }

    const payload = JSON.parse(rawBody) as PossiblePhaseRequest;
    const result = await runPossiblePhaseCalculation(payload);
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
