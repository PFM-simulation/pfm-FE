import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DEFAULT_LAB_HEALTH_URL = 'https://lab.cmsl-kookmin.com/health';
const HEALTH_CHECK_TIMEOUT_MS = 5_000;

function getLabHealthUrl(): string {
  return process.env.PFM_HEALTH_CHECK_URL?.trim() || DEFAULT_LAB_HEALTH_URL;
}

function healthCheckError(message: string): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'HEALTH_CHECK_FAILED',
        message,
      },
    },
    {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function GET(): Promise<NextResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(getLabHealthUrl(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return healthCheckError(`Health endpoint returned HTTP ${response.status}.`);
    }

    const payload: unknown = await response.json();
    if (!isJsonObject(payload)) {
      return healthCheckError('Health endpoint did not return a JSON object.');
    }

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return healthCheckError('Health endpoint did not return a response.');
  } finally {
    clearTimeout(timeout);
  }
}
