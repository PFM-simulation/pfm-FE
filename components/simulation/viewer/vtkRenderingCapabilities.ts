import type { VtkRenderingSupport } from './vtkRenderingPreferences';

export type VtkWebGpuUnavailableReason =
  | 'insecure-context'
  | 'api-unavailable'
  | 'adapter-unavailable'
  | 'adapter-error'
  | null;

export interface VtkRenderingCapabilities extends VtkRenderingSupport {
  status: 'checking' | 'ready';
  webGpuUnavailableReason: VtkWebGpuUnavailableReason;
}

export const INITIAL_VTK_RENDERING_CAPABILITIES: Readonly<VtkRenderingCapabilities> = {
  status: 'checking',
  webgl: false,
  webgpu: false,
  webGpuUnavailableReason: null,
};

interface BrowserGpuAdapter {
  requestDevice: () => Promise<{ destroy?: () => void }>;
}

interface BrowserGpu {
  requestAdapter: (options?: { powerPreference?: 'high-performance' | 'low-power' }) => Promise<BrowserGpuAdapter | null>;
}

function detectWebGlSupport(): boolean {
  if (typeof document === 'undefined') return false;

  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return false;

    const loseContext = context.getExtension('WEBGL_lose_context');
    loseContext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

async function detectWebGpuSupport(): Promise<{
  supported: boolean;
  reason: VtkWebGpuUnavailableReason;
}> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { supported: false, reason: 'api-unavailable' };
  }
  if (!window.isSecureContext) {
    return { supported: false, reason: 'insecure-context' };
  }

  const gpu = (navigator as Navigator & { gpu?: BrowserGpu }).gpu;
  if (!gpu) return { supported: false, reason: 'api-unavailable' };

  try {
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return { supported: false, reason: 'adapter-unavailable' };

    const device = await adapter.requestDevice();
    device.destroy?.();
    return { supported: true, reason: null };
  } catch {
    return { supported: false, reason: 'adapter-error' };
  }
}

let capabilityPromise: Promise<VtkRenderingCapabilities> | null = null;

/** Detects actual browser graphics APIs once per page without retaining the requested GPU adapter. */
export function detectVtkRenderingCapabilities(): Promise<VtkRenderingCapabilities> {
  if (!capabilityPromise) {
    capabilityPromise = detectWebGpuSupport().then(webGpu => ({
      status: 'ready',
      webgl: detectWebGlSupport(),
      webgpu: webGpu.supported,
      webGpuUnavailableReason: webGpu.reason,
    }));
  }

  return capabilityPromise;
}
