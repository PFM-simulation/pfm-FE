'use client';

import { useCallback, useMemo, useState } from 'react';
import type { IntegratedChartView } from './IntegratedChartTypes';
import { createIntegratedViewport, projectIntegratedViewport, updateIntegratedViewport, type IntegratedViewport, type IntegratedViewportAction, type IntegratedViewportAxis } from './integratedChartViewport';

export interface IntegratedViewportController {
  viewport: IntegratedViewport;
  charts: IntegratedChartView[];
  setScale: (axis: IntegratedViewportAxis, value: number) => void;
  zoom: (factor: number) => void;
  pan: (axis: IntegratedViewportAxis, fraction: number) => void;
  drag: (xFraction: number, yFraction: number) => void;
  reset: () => void;
}

/** Share one viewport between inline and expanded plots; new data/axis selections start fitted to their domains. */
export function useIntegratedChartViewport(charts: IntegratedChartView[]): IntegratedViewportController {
  const initial = useMemo(createIntegratedViewport, [charts]);
  const [state, setState] = useState({ source: charts, viewport: initial });
  const viewport = state.source === charts ? state.viewport : initial;
  const displayed = useMemo(() => projectIntegratedViewport(charts, viewport), [charts, viewport]);
  const dispatch = useCallback((action: IntegratedViewportAction) => {
    setState(previous => ({ source: charts, viewport: updateIntegratedViewport(previous.source === charts ? previous.viewport : initial, action, charts) }));
  }, [charts, initial]);
  const pan = useCallback((axis: IntegratedViewportAxis, fraction: number) => dispatch({ type: 'pan', axis, fraction }), [dispatch]);
  const drag = useCallback((xFraction: number, yFraction: number) => dispatch({ type: 'drag', xFraction, yFraction }), [dispatch]);

  return { viewport, charts: displayed, pan, drag,
    setScale: (axis, value) => dispatch({ type: 'scale', axis, value }),
    zoom: factor => dispatch({ type: 'zoom', factor }),
    reset: () => dispatch({ type: 'reset' }),
  };
}
