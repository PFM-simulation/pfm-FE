'use client';

import { useEffect, useState } from 'react';

import {
  detectVtkRenderingCapabilities,
  INITIAL_VTK_RENDERING_CAPABILITIES,
  type VtkRenderingCapabilities,
} from './vtkRenderingCapabilities';

/** Publishes browser-local WebGL/WebGPU support for settings and renderer selection. */
export function useVtkRenderingCapabilities(): VtkRenderingCapabilities {
  const [capabilities, setCapabilities] = useState<VtkRenderingCapabilities>({
    ...INITIAL_VTK_RENDERING_CAPABILITIES,
  });

  useEffect(() => {
    let cancelled = false;
    void detectVtkRenderingCapabilities().then(detected => {
      if (!cancelled) setCapabilities(detected);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return capabilities;
}
