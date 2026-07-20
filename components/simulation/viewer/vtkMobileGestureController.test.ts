import { describe, expect, it, vi } from 'vitest';

import {
  createVtkMobileGestureRecognizer,
  installVtkMobileGestureRecognizer,
  type VtkTouchGestureInteractor,
  type VtkTouchPositions,
} from './vtkMobileGestureController';

function createInteractor(): VtkTouchGestureInteractor {
  return {
    startPinchEvent: vi.fn(),
    pinchEvent: vi.fn(),
    endPinchEvent: vi.fn(),
    startPanEvent: vi.fn(),
    panEvent: vi.fn(),
    endPanEvent: vi.fn(),
    leftButtonReleaseEvent: vi.fn(),
    leftButtonPressEvent: vi.fn(),
    mouseMoveEvent: vi.fn(),
    render: vi.fn(),
    setContainer: vi.fn(),
  };
}

const twoTouches: VtkTouchPositions = {
  1: { x: 0, y: 0 },
  2: { x: 10, y: 0 },
};

const threeTouches: VtkTouchPositions = {
  ...twoTouches,
  3: { x: 20, y: 0 },
};

describe('vtkMobileGestureController', () => {
  it('leaves one-finger movement to the existing VTK trackball rotation', () => {
    const interactor = createInteractor();
    const controller = createVtkMobileGestureRecognizer(interactor);
    const oneTouch = { 1: { x: 4, y: 8 } };

    controller.recognizeGesture('TouchStart', oneTouch);
    controller.recognizeGesture('TouchMove', oneTouch);

    expect(interactor.startPinchEvent).not.toHaveBeenCalled();
    expect(interactor.startPanEvent).not.toHaveBeenCalled();
  });

  it('maps two fingers exclusively to pinch zoom', () => {
    const interactor = createInteractor();
    const controller = createVtkMobileGestureRecognizer(interactor);
    const expandedTouches = {
      1: { x: -5, y: 0 },
      2: { x: 15, y: 0 },
    };

    controller.recognizeGesture('TouchStart', twoTouches);
    controller.recognizeGesture('TouchMove', expandedTouches);
    controller.recognizeGesture('TouchEnd', { 1: expandedTouches[1] });

    expect(interactor.startPinchEvent).toHaveBeenCalledWith({
      scale: 1,
      touches: twoTouches,
    });
    expect(interactor.pinchEvent).toHaveBeenCalledWith({
      scale: 2,
      touches: expandedTouches,
    });
    expect(interactor.endPinchEvent).toHaveBeenCalledOnce();
    expect(interactor.startPanEvent).not.toHaveBeenCalled();
  });

  it('switches from two-finger zoom to three-finger pan without overlapping gestures', () => {
    const interactor = createInteractor();
    const controller = createVtkMobileGestureRecognizer(interactor);
    const movedThreeTouches = {
      1: { x: 5, y: -3 },
      2: { x: 15, y: -3 },
      3: { x: 25, y: -3 },
    };

    controller.recognizeGesture('TouchStart', twoTouches);
    controller.recognizeGesture('TouchStart', threeTouches);
    controller.recognizeGesture('TouchMove', movedThreeTouches);

    expect(interactor.endPinchEvent).toHaveBeenCalledOnce();
    expect(interactor.startPanEvent).toHaveBeenCalledWith({
      translation: [0, 0],
      touches: threeTouches,
    });
    expect(interactor.panEvent).toHaveBeenCalledWith({
      translation: [5, -3],
      touches: movedThreeTouches,
    });
  });

  it('intercepts multi-pointer input without replacing the read-only VTK recognizer', () => {
    const interactor = createInteractor();
    const container = document.createElement('div');
    const nativePointerDown = vi.fn();
    container.addEventListener('pointerdown', nativePointerDown);
    const uninstall = installVtkMobileGestureRecognizer(interactor, container);

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      pointerId: number,
    ) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerId: { value: pointerId },
        pointerType: { value: 'touch' },
        clientX: { value: pointerId * 10 },
        clientY: { value: 0 },
      });
      container.dispatchEvent(event);
    };

    dispatchPointer('pointerdown', 1);
    dispatchPointer('pointerdown', 2);

    expect(nativePointerDown).toHaveBeenCalledOnce();
    expect(interactor.leftButtonReleaseEvent).toHaveBeenCalledOnce();
    expect(interactor.startPinchEvent).toHaveBeenCalledOnce();

    dispatchPointer('pointerup', 2);
    dispatchPointer('pointermove', 1);
    expect(interactor.endPinchEvent).toHaveBeenCalledOnce();
    expect(interactor.leftButtonPressEvent).toHaveBeenCalledOnce();
    expect(interactor.mouseMoveEvent).toHaveBeenCalledOnce();

    uninstall();
    dispatchPointer('pointerdown', 3);
    expect(nativePointerDown).toHaveBeenCalledTimes(2);
  });
});
