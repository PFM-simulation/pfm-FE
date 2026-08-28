export type VtkTouchGestureEvent = 'TouchStart' | 'TouchMove' | 'TouchEnd';

export interface VtkTouchPosition {
  x: number;
  y: number;
}

export type VtkTouchPositions = Record<string, VtkTouchPosition>;

interface VtkPointerCallData {
  position: VtkTouchPosition;
  deviceType: 'mouse' | 'pen' | 'touch';
  shiftKey?: boolean;
  controlKey?: boolean;
  altKey?: boolean;
}

export interface VtkTouchGestureInteractor {
  startPinchEvent: (callData: { scale: number; touches: VtkTouchPositions }) => void;
  pinchEvent: (callData: { scale: number; touches: VtkTouchPositions }) => void;
  endPinchEvent: () => void;
  startPanEvent: (callData: { translation: [number, number]; touches: VtkTouchPositions }) => void;
  panEvent: (callData: { translation: [number, number]; touches: VtkTouchPositions }) => void;
  endPanEvent: () => void;
  leftButtonReleaseEvent?: (callData: VtkPointerCallData) => void;
  leftButtonPressEvent?: (callData: VtkPointerCallData) => void;
  mouseMoveEvent?: (callData: VtkPointerCallData) => void;
  findPokedRenderer?: (x: number, y: number) => unknown;
  render?: () => void;
  setContainer?: (container: HTMLElement | null) => void;
  setCurrentRenderer?: (renderer: unknown) => void;
}

type ActiveGesture =
  | { kind: 'pinch'; initialDistance: number }
  | { kind: 'pan'; initialCentroid: [number, number] }
  | null;

function getFinitePositions(positions: VtkTouchPositions): VtkTouchPosition[] {
  return Object.values(positions).filter(position => (
    Number.isFinite(position.x) && Number.isFinite(position.y)
  ));
}

function getDistance(positions: VtkTouchPosition[]): number {
  if (positions.length !== 2) return 0;
  return Math.hypot(
    positions[1].x - positions[0].x,
    positions[1].y - positions[0].y,
  );
}

function getCentroid(positions: VtkTouchPosition[]): [number, number] {
  const total = positions.reduce<[number, number]>(
    (sum, position) => [sum[0] + position.x, sum[1] + position.y],
    [0, 0],
  );
  return [total[0] / positions.length, total[1] / positions.length];
}

export function createVtkMobileGestureRecognizer(
  interactor: VtkTouchGestureInteractor,
) {
  let activeGesture: ActiveGesture = null;

  const endActiveGesture = () => {
    if (activeGesture?.kind === 'pinch') {
      interactor.render?.();
      interactor.endPinchEvent();
    } else if (activeGesture?.kind === 'pan') {
      interactor.render?.();
      interactor.endPanEvent();
    }
    activeGesture = null;
  };

  const beginGesture = (
    finitePositions: VtkTouchPosition[],
    positions: VtkTouchPositions,
  ) => {
    endActiveGesture();

    if (finitePositions.length === 2) {
      const initialDistance = getDistance(finitePositions);
      if (initialDistance <= Number.EPSILON) return;
      activeGesture = { kind: 'pinch', initialDistance };
      interactor.startPinchEvent({ scale: 1, touches: positions });
      return;
    }

    if (finitePositions.length === 3) {
      activeGesture = {
        kind: 'pan',
        initialCentroid: getCentroid(finitePositions),
      };
      interactor.startPanEvent({ translation: [0, 0], touches: positions });
    }
  };

  const recognizeGesture = (
    event: VtkTouchGestureEvent,
    positions: VtkTouchPositions,
  ) => {
    const finitePositions = getFinitePositions(positions);

    if (event === 'TouchEnd' || finitePositions.length <= 1 || finitePositions.length > 3) {
      endActiveGesture();
      return;
    }

    const expectedKind = finitePositions.length === 2 ? 'pinch' : 'pan';
    if (event === 'TouchStart' || activeGesture?.kind !== expectedKind) {
      beginGesture(finitePositions, positions);
      return;
    }

    if (activeGesture?.kind === 'pinch') {
      const distance = getDistance(finitePositions);
      if (distance <= Number.EPSILON) return;
      interactor.pinchEvent({
        scale: distance / activeGesture.initialDistance,
        touches: positions,
      });
      return;
    }

    if (activeGesture?.kind === 'pan') {
      const centroid = getCentroid(finitePositions);
      interactor.panEvent({
        translation: [
          centroid[0] - activeGesture.initialCentroid[0],
          centroid[1] - activeGesture.initialCentroid[1],
        ],
        touches: positions,
      });
    }
  };

  return {
    recognizeGesture,
    reset: endActiveGesture,
  };
}

export function installVtkViewerInteractionController(
  interactor: VtkTouchGestureInteractor,
  container: HTMLElement,
): () => void {
  const controller = createVtkMobileGestureRecognizer(interactor);
  const activePointers = new Map<number, VtkTouchPosition>();
  let customGestureActive = false;
  let manualSinglePointerActive = false;
  let shiftPanPointerId: number | null = null;
  let shiftPanPosition: VtkTouchPosition | null = null;

  const getPointerPosition = (event: PointerEvent): VtkTouchPosition => {
    const canvas = container.querySelector('canvas');
    const bounds = (canvas ?? container).getBoundingClientRect();
    const width = canvas?.width ?? bounds.width;
    const height = canvas?.height ?? bounds.height;
    const scaleX = bounds.width > 0 ? width / bounds.width : 1;
    const scaleY = bounds.height > 0 ? height / bounds.height : 1;

    return {
      x: (event.clientX - bounds.left) * scaleX,
      y: (bounds.bottom - event.clientY) * scaleY,
    };
  };
  const getPositions = (): VtkTouchPositions => Object.fromEntries(
    [...activePointers.entries()].map(([pointerId, position]) => [String(pointerId), position]),
  );
  const suppressNativeGesture = (event: PointerEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const buildShiftPanCallData = (position: VtkTouchPosition): VtkPointerCallData => ({
    position,
    deviceType: 'mouse',
    shiftKey: true,
    controlKey: false,
    altKey: false,
  });
  const finishShiftPan = (event?: PointerEvent) => {
    if (shiftPanPointerId === null || !shiftPanPosition) return;

    interactor.leftButtonReleaseEvent?.(buildShiftPanCallData(shiftPanPosition));
    if (container.hasPointerCapture?.(shiftPanPointerId)) {
      container.releasePointerCapture?.(shiftPanPointerId);
    }
    shiftPanPointerId = null;
    shiftPanPosition = null;
    if (event) suppressNativeGesture(event);
  };
  const resetNativePointerState = () => {
    interactor.setContainer?.(null);
    interactor.setContainer?.(container);
  };
  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button === 0 && event.shiftKey) {
      shiftPanPointerId = event.pointerId;
      shiftPanPosition = getPointerPosition(event);
      const renderer = interactor.findPokedRenderer?.(
        shiftPanPosition.x,
        shiftPanPosition.y,
      );
      if (renderer) interactor.setCurrentRenderer?.(renderer);
      container.setPointerCapture?.(event.pointerId);
      interactor.leftButtonPressEvent?.(buildShiftPanCallData(shiftPanPosition));
      suppressNativeGesture(event);
      return;
    }

    if (event.pointerType !== 'touch') return;

    activePointers.set(event.pointerId, getPointerPosition(event));
    if (activePointers.size < 2 && !manualSinglePointerActive) return;

    if (!customGestureActive && activePointers.size >= 2) {
      const firstPosition = activePointers.values().next().value as VtkTouchPosition;
      interactor.leftButtonReleaseEvent?.({ position: firstPosition, deviceType: 'touch' });
      manualSinglePointerActive = false;
      customGestureActive = true;
    }
    if (customGestureActive) controller.recognizeGesture('TouchStart', getPositions());
    suppressNativeGesture(event);
  };
  const handlePointerMove = (event: PointerEvent) => {
    if (event.pointerId === shiftPanPointerId) {
      shiftPanPosition = getPointerPosition(event);
      interactor.mouseMoveEvent?.(buildShiftPanCallData(shiftPanPosition));
      suppressNativeGesture(event);
      return;
    }

    if (event.pointerType !== 'touch' || !activePointers.has(event.pointerId)) return;

    activePointers.set(event.pointerId, getPointerPosition(event));
    if (manualSinglePointerActive) {
      interactor.mouseMoveEvent?.({
        position: activePointers.get(event.pointerId) as VtkTouchPosition,
        deviceType: 'touch',
      });
      suppressNativeGesture(event);
      return;
    }
    if (!customGestureActive) return;

    if (customGestureActive && activePointers.size >= 2 && activePointers.size <= 3) {
      controller.recognizeGesture('TouchMove', getPositions());
    }
    suppressNativeGesture(event);
  };
  const handlePointerEnd = (event: PointerEvent) => {
    if (event.pointerId === shiftPanPointerId) {
      shiftPanPosition = getPointerPosition(event);
      finishShiftPan(event);
      return;
    }

    if (event.pointerType !== 'touch' || !activePointers.has(event.pointerId)) return;

    const endedPosition = getPointerPosition(event);
    activePointers.delete(event.pointerId);
    if (manualSinglePointerActive) {
      suppressNativeGesture(event);
      if (activePointers.size === 0) {
        interactor.leftButtonReleaseEvent?.({ position: endedPosition, deviceType: 'touch' });
        manualSinglePointerActive = false;
        resetNativePointerState();
      }
      return;
    }
    if (!customGestureActive) return;

    suppressNativeGesture(event);
    if (customGestureActive && activePointers.size >= 2 && activePointers.size <= 3) {
      controller.recognizeGesture('TouchStart', getPositions());
      return;
    }

    controller.recognizeGesture('TouchEnd', getPositions());
    customGestureActive = false;
    resetNativePointerState();
    if (activePointers.size === 1) {
      const remainingPosition = activePointers.values().next().value as VtkTouchPosition;
      manualSinglePointerActive = true;
      interactor.leftButtonPressEvent?.({ position: remainingPosition, deviceType: 'touch' });
    }
  };

  container.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: false });
  container.addEventListener('pointermove', handlePointerMove, { capture: true, passive: false });
  container.addEventListener('pointerup', handlePointerEnd, { capture: true, passive: false });
  container.addEventListener('pointercancel', handlePointerEnd, { capture: true, passive: false });

  return () => {
    container.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    container.removeEventListener('pointermove', handlePointerMove, { capture: true });
    container.removeEventListener('pointerup', handlePointerEnd, { capture: true });
    container.removeEventListener('pointercancel', handlePointerEnd, { capture: true });
    finishShiftPan();
    controller.reset();
    if (manualSinglePointerActive) {
      const position = activePointers.values().next().value as VtkTouchPosition | undefined;
      if (position) interactor.leftButtonReleaseEvent?.({ position, deviceType: 'touch' });
    }
    activePointers.clear();
  };
}
