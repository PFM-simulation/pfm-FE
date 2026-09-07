import { act, cleanup, renderHook } from '@testing-library/react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FLOATING_CHAT_BUTTON_SIZE, useFloatingChatResize } from '@/components/simulation/workbench/useFloatingChatResize';

afterEach(() => { cleanup(); localStorage.clear(); });

const desktop = { width: 1200, height: 1000, left: 0, top: 0 };
const bottomRight = { x: desktop.width - FLOATING_CHAT_BUTTON_SIZE - 16, y: desktop.height - FLOATING_CHAT_BUTTON_SIZE - 16 };

describe('floating chat resize', () => {
  it('anchors keyboard resizing and retains the preferred size across close and smaller viewports', () => {
    const { result, rerender } = renderHook(useFloatingChatResize, {
      initialProps: { viewport: desktop, position: bottomRight, active: true },
    });
    const initial = result.current.layout!;
    const key = (value: string) => ({
      key: value, preventDefault: vi.fn(), stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent<HTMLButtonElement>);
    act(() => result.current.onKeyDown(key('ArrowLeft')));
    act(() => result.current.onKeyDown(key('ArrowUp')));
    const resized = result.current.layout!;
    expect(resized.width).toBe(initial.width + 16);
    expect(resized.height).toBe(initial.height + 16);
    expect(resized.left + resized.width).toBe(initial.left + initial.width);
    expect(resized.top + resized.height).toBe(initial.top + initial.height);

    rerender({ viewport: desktop, position: bottomRight, active: false });
    rerender({ viewport: desktop, position: bottomRight, active: true });
    expect(result.current.layout).toEqual(resized);
    rerender({ viewport: { width: 390, height: 600, left: 0, top: 0 }, position: { x: 390 - FLOATING_CHAT_BUTTON_SIZE - 16, y: 600 - FLOATING_CHAT_BUTTON_SIZE - 16 }, active: true });
    expect(result.current.layout!.width).toBe(358);
    expect(result.current.layout!.height).toBe(600 - FLOATING_CHAT_BUTTON_SIZE - 44);
    rerender({ viewport: desktop, position: bottomRight, active: true });
    expect(result.current.layout).toEqual(resized);
  });

  it('resizes from the opposite corner, enforces minimums and releases capture when cancelled', () => {
    const { result } = renderHook(useFloatingChatResize, {
      initialProps: { viewport: desktop, position: { x: 16, y: 16 }, active: true },
    });
    const target = document.createElement('button');
    target.setPointerCapture = vi.fn();
    target.hasPointerCapture = vi.fn(() => true);
    target.releasePointerCapture = vi.fn();
    const pointer = (x: number, y: number) => ({
      pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y,
      currentTarget: target, preventDefault: vi.fn(), stopPropagation: vi.fn(),
    } as unknown as PointerEvent<HTMLButtonElement>);
    const initial = result.current.layout!;
    expect(initial.growsLeft).toBe(false);
    expect(initial.growsUp).toBe(false);
    act(() => result.current.onPointerDown(pointer(456, 708)));
    act(() => result.current.onPointerMove(pointer(656, 808)));
    expect(result.current.layout!.width).toBe(640);
    expect(result.current.layout!.height).toBe(720);
    expect(result.current.layout!.left).toBe(initial.left);
    expect(result.current.layout!.top).toBe(initial.top);
    act(() => result.current.onPointerMove(pointer(-1000, -1000)));
    expect(result.current.layout!.width).toBe(320);
    expect(result.current.layout!.height).toBe(320);
    act(() => result.current.onPointerEnd(pointer(-1000, -1000)));
    expect(target.releasePointerCapture).toHaveBeenCalledWith(1);
    act(() => result.current.onPointerMove(pointer(656, 808)));
    expect(result.current.layout!.width).toBe(320);
  });
});
