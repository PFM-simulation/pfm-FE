import { beforeEach, describe, expect, it, vi } from 'vitest';

const geminiMock = vi.hoisted(() => ({
  generateContent: vi.fn(),
  getGenerativeModel: vi.fn(),
  GoogleGenerativeAI: vi.fn(),
}));

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: geminiMock.GoogleGenerativeAI,
}));

import handler from './chat';

type HandlerRequest = Parameters<typeof handler>[0];
type HandlerResponse = Parameters<typeof handler>[1];

function createRequest(method: string, body: unknown): HandlerRequest {
  return { method, body } as unknown as HandlerRequest;
}

function createResponse() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status: vi.fn((status: number) => {
      res.statusCode = status;
      return res;
    }),
    json: vi.fn((body: unknown) => {
      res.body = body;
      return res;
    }),
  };

  return res;
}

function asResponse(response: ReturnType<typeof createResponse>): HandlerResponse {
  return response as unknown as HandlerResponse;
}

describe('/api/chat', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.unstubAllEnvs();
    geminiMock.generateContent.mockReset();
    geminiMock.getGenerativeModel.mockReset();
    geminiMock.GoogleGenerativeAI.mockReset();
    geminiMock.getGenerativeModel.mockReturnValue({
      generateContent: geminiMock.generateContent,
    });
    geminiMock.GoogleGenerativeAI.mockImplementation(function GoogleGenerativeAIMock() {
      return {
      getGenerativeModel: geminiMock.getGenerativeModel,
      };
    });
  });

  it('returns a standard error envelope for non-POST requests', async () => {
    const res = createResponse();

    await handler(createRequest('GET', null), asResponse(res));

    expect(res.status).toHaveBeenCalledWith(405);
    expect(res.body).toEqual({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Method not allowed',
      },
    });
  });

  it('rejects empty message bodies before reaching Gemini', async () => {
    const res = createResponse();

    await handler(createRequest('POST', { message: '   ' }), asResponse(res));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Message must be a non-empty string.',
        details: {
          field: 'message',
          reason: 'required_string',
        },
      },
    });
    expect(geminiMock.GoogleGenerativeAI).not.toHaveBeenCalled();
  });

  it('returns a configuration envelope when Gemini is not configured', async () => {
    const res = createResponse();
    vi.stubEnv('GEMINI_API_KEY', '');

    await handler(createRequest('POST', { message: 'simulate grain shrinkage' }), asResponse(res));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.body).toEqual({
      error: {
        code: 'CONFIGURATION_ERROR',
        message: 'Server configuration error.',
      },
    });
    expect(geminiMock.GoogleGenerativeAI).not.toHaveBeenCalled();
  });

  it('keeps successful Gemini JSON responses unchanged', async () => {
    const res = createResponse();
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    geminiMock.generateContent.mockResolvedValue({
      response: {
        text: () => JSON.stringify({
          simulation_type: 'grain_shrinkage',
          params: { im: 100 },
          reasoning: 'ok',
        }),
      },
    });

    await handler(createRequest('POST', { message: ' simulate grain shrinkage ' }), asResponse(res));

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.body).toEqual({
      simulation_type: 'grain_shrinkage',
      params: { im: 100 },
      reasoning: 'ok',
    });
    expect(geminiMock.generateContent).toHaveBeenCalledWith(
      expect.stringContaining('User Request: simulate grain shrinkage'),
    );
  });
});
