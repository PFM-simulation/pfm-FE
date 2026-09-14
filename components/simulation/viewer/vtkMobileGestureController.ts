export type VtkTouchGestureEvent = 'TouchStart' | 'TouchMove' | 'TouchEnd';

export type VtkMouseInteractionMode = 'rotate' | 'pan' | 'spin';

export interface VtkViewerInteractionOptions {
  getMouseInteractionMode?: () => VtkMouseInteractionMode;
  getTouchInteractionMode?: () => VtkMouseInteractionMode;
  is2dViewLocked?: () => boolean;
}

export interface VtkViewerInteractionController {
  dispose: () => void;
  reset: () => void;
}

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
  handlePointerCancel?: (event: PointerEvent) => void;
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

/** Owns pointer lifetimes and maps locked single-pointer input to camera pan on every device. */
export function installVtkViewerInteractionController(
  interactor: VtkTouchGestureInteractor,
  container: HTMLElement,
  options: VtkViewerInteractionOptions = {},
): VtkViewerInteractionController {
  const controller = createVtkMobileGestureRecognizer(interactor);
  const activePointers = new Map<number, VtkTouchPosition>();
  const nativePointers = new Map<number, PointerEvent>();
  let singlePointerModifiers: Pick<VtkPointerCallData, 'shiftKey' | 'controlKey'> = {};
  const getSinglePointerModifiers = () => {
    const mode = options.getTouchInteractionMode?.() ?? 'rotate';
    return { shiftKey: mode === 'pan' || (mode === 'rotate' && !!options.is2dViewLocked?.()), controlKey: mode === 'spin' };
  };
  let customGestureActive = false;
  let manualSinglePointerActive = false;
  let mouseOverridePointerId: number | null = null;
  let mouseOverridePosition: VtkTouchPosition | null = null;
  let mouseOverrideStartPosition: VtkTouchPosition | null = null;
  let mouseOverrideModifiers: Pick<VtkPointerCallData, 'shiftKey' | 'controlKey' | 'altKey'> | null = null;
  let mouseOverrideMoved = false;
  let suppressNextMouseClick = false;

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
  const stopNativeMouseInteraction = (event: PointerEvent) => {
    event.stopImmediatePropagation();
  };
  const buildMouseInteractionCallData = (
    position: VtkTouchPosition,
    modifiers: Pick<VtkPointerCallData, 'shiftKey' | 'controlKey' | 'altKey'>,
  ): VtkPointerCallData => ({
    position,
    deviceType: 'mouse',
    ...modifiers,
  });
  const getMouseOverrideModifiers = (
    event: PointerEvent,
  ): Pick<VtkPointerCallData, 'shiftKey' | 'controlKey' | 'altKey'> | null => {
    if (event.shiftKey) {
      return {
        shiftKey: true,
        controlKey: event.ctrlKey,
        altKey: event.altKey,
      };
    }
    if (event.ctrlKey || event.altKey) return null;

    const configuredMode = options.getMouseInteractionMode?.() ?? 'rotate';
    const effectiveMode = options.is2dViewLocked?.() && configuredMode === 'rotate'
      ? 'pan'
      : configuredMode;
    if (effectiveMode === 'rotate') return null;

    return {
      shiftKey: effectiveMode === 'pan',
      controlKey: effectiveMode === 'spin',
      altKey: false,
    };
  };
  const finishMouseOverride = (event?: PointerEvent) => {
    const pointerId = mouseOverridePointerId;
    if (pointerId !== null && mouseOverridePosition && mouseOverrideModifiers) {
      interactor.leftButtonReleaseEvent?.(buildMouseInteractionCallData(
        mouseOverridePosition,
        mouseOverrideModifiers,
      ));
    }
    if (event?.type === 'pointerup' && mouseOverrideMoved) {
      suppressNextMouseClick = true;
    }
    mouseOverridePointerId = null;
    mouseOverridePosition = null;
    mouseOverrideStartPosition = null;
    mouseOverrideModifiers = null;
    mouseOverrideMoved = false;
    if (pointerId !== null && container.hasPointerCapture?.(pointerId)) {
      container.releasePointerCapture?.(pointerId);
    }
    if (event) stopNativeMouseInteraction(event);
  };
  const resetNativePointerState = () => {
    interactor.setContainer?.(null);
    interactor.setContainer?.(container);
  };
  const resetInteraction = () => {
    const capturedPointerIds = [...activePointers.keys(), ...nativePointers.keys()];
    finishMouseOverride();
    controller.reset();
    if (manualSinglePointerActive) {
      const position = activePointers.values().next().value as VtkTouchPosition | undefined;
      if (position) interactor.leftButtonReleaseEvent?.({ position, deviceType: 'touch' });
    }
    // Rebinding clears vtk's pointer cache, but does not end its camera style/animation.
    nativePointers.forEach(event => interactor.handlePointerCancel?.(event));
    nativePointers.clear();
    activePointers.clear();
    customGestureActive = false;
    manualSinglePointerActive = false;
    suppressNextMouseClick = false;
    capturedPointerIds.forEach(pointerId => {
      if (container.hasPointerCapture?.(pointerId)) container.releasePointerCapture?.(pointerId);
    });
    resetNativePointerState();
  };
  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') suppressNextMouseClick = false;

    const mouseOverride = event.pointerType === 'mouse' && event.button === 0
      ? getMouseOverrideModifiers(event)
      : null;
    if (mouseOverride) {
      mouseOverridePointerId = event.pointerId;
      mouseOverridePosition = getPointerPosition(event);
      mouseOverrideStartPosition = mouseOverridePosition;
      mouseOverrideModifiers = mouseOverride;
      mouseOverrideMoved = false;
      const renderer = interactor.findPokedRenderer?.(
        mouseOverridePosition.x,
        mouseOverridePosition.y,
      );
      if (renderer) interactor.setCurrentRenderer?.(renderer);
      container.setPointerCapture?.(event.pointerId);
      interactor.leftButtonPressEvent?.(buildMouseInteractionCallData(
        mouseOverridePosition,
        mouseOverride,
      ));
      stopNativeMouseInteraction(event);
      return;
    }

    nativePointers.set(event.pointerId, event);
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;

    activePointers.set(event.pointerId, getPointerPosition(event));
    if (activePointers.size === 1 && (options.is2dViewLocked?.() || options.getTouchInteractionMode?.() === 'pan' || options.getTouchInteractionMode?.() === 'spin')) {
      // Honor the selected camera mode for one-finger/pen input; locked rotation becomes pan.
      nativePointers.delete(event.pointerId);
      manualSinglePointerActive = true;
      singlePointerModifiers = getSinglePointerModifiers();
      container.setPointerCapture?.(event.pointerId);
      interactor.leftButtonPressEvent?.({
        position: getPointerPosition(event), deviceType: event.pointerType, ...singlePointerModifiers,
      });
      stopNativeMouseInteraction(event);
      return;
    }
    if (activePointers.size < 2 && !manualSinglePointerActive) return;
    nativePointers.delete(event.pointerId);
    container.setPointerCapture?.(event.pointerId);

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
    if (event.pointerId === mouseOverridePointerId && mouseOverrideModifiers) {
      mouseOverridePosition = getPointerPosition(event);
      if (
        mouseOverrideStartPosition
        && Math.hypot(
          mouseOverridePosition.x - mouseOverrideStartPosition.x,
          mouseOverridePosition.y - mouseOverrideStartPosition.y,
        ) >= 3
      ) {
        mouseOverrideMoved = true;
      }
      interactor.mouseMoveEvent?.(buildMouseInteractionCallData(
        mouseOverridePosition,
        mouseOverrideModifiers,
      ));
      suppressNativeGesture(event);
      return;
    }

    if (!activePointers.has(event.pointerId)) return;

    activePointers.set(event.pointerId, getPointerPosition(event));
    if (manualSinglePointerActive) {
      interactor.mouseMoveEvent?.({
        position: activePointers.get(event.pointerId) as VtkTouchPosition,
        deviceType: 'touch',
        ...singlePointerModifiers,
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
    nativePointers.delete(event.pointerId);
    if (event.pointerId === mouseOverridePointerId) {
      mouseOverridePosition = getPointerPosition(event);
      finishMouseOverride(event);
      return;
    }

    if (!activePointers.has(event.pointerId)) return;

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
      singlePointerModifiers = getSinglePointerModifiers();
      interactor.leftButtonPressEvent?.({
        position: remainingPosition, deviceType: 'touch', ...singlePointerModifiers,
      });
    }
  };
  const handleLostPointerCapture = (event: PointerEvent): void => {
    if (event.target !== container || container.hasPointerCapture?.(event.pointerId)) return;
    if (event.pointerId === mouseOverridePointerId
      || activePointers.has(event.pointerId)
      || nativePointers.has(event.pointerId)) resetInteraction();
  };
  const handleVisibilityChange = (): void => {
    if (document.hidden) resetInteraction();
  };
  const handleClick = (event: MouseEvent) => {
    if (!suppressNextMouseClick) return;

    suppressNextMouseClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  container.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: false });
  container.addEventListener('pointermove', handlePointerMove, { capture: true, passive: false });
  container.addEventListener('pointerup', handlePointerEnd, { capture: true, passive: false });
  container.addEventListener('pointercancel', handlePointerEnd, { capture: true, passive: false });
  container.addEventListener('click', handleClick, { capture: true });
  container.addEventListener('lostpointercapture', handleLostPointerCapture);
  window.addEventListener('blur', resetInteraction);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    dispose: () => {
      container.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      container.removeEventListener('pointermove', handlePointerMove, { capture: true });
      container.removeEventListener('pointerup', handlePointerEnd, { capture: true });
      container.removeEventListener('pointercancel', handlePointerEnd, { capture: true });
      container.removeEventListener('click', handleClick, { capture: true });
      container.removeEventListener('lostpointercapture', handleLostPointerCapture);
      window.removeEventListener('blur', resetInteraction);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resetInteraction();
    },
    reset: resetInteraction,
  };
}
