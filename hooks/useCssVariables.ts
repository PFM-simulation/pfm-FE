import { useEffect, useLayoutEffect } from 'react';
import type { RefObject } from 'react';

export type CssVariableMap = Record<`--${string}`, string | number | null | undefined>;

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useApplyCssVariables<TElement extends HTMLElement | SVGElement>(
  ref: RefObject<TElement | null>,
  variables: CssVariableMap,
) {
  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const variableEntries = Object.entries(variables) as Array<
      [`--${string}`, string | number | null | undefined]
    >;
    const previousValues = new Map<string, string>();

    variableEntries.forEach(([name, value]) => {
      previousValues.set(name, element.style.getPropertyValue(name));

      if (value === null || value === undefined) {
        element.style.removeProperty(name);
        return;
      }

      element.style.setProperty(name, String(value));
    });

    return () => {
      variableEntries.forEach(([name]) => {
        const previousValue = previousValues.get(name);

        if (previousValue) {
          element.style.setProperty(name, previousValue);
          return;
        }

        element.style.removeProperty(name);
      });
    };
  }, [ref, variables]);
}
