import { describe, expect, it, vi } from 'vitest';

import { detachStaleFieldActors } from './vtkFieldTransition';

describe('detachStaleFieldActors', () => {
  it('removes the rendered field and profile actors before the replacement field loads', () => {
    const removeActor = vi.fn();
    const render = vi.fn();
    const scene = {
      actor: { id: 'field' },
      actorAdded: true,
      profileLineActor: { id: 'profile' },
      profileLineActorAdded: true,
      genericRenderWindow: {
        getRenderer: () => ({ removeActor }),
        getRenderWindow: () => ({ render }),
      },
    };

    expect(detachStaleFieldActors(scene)).toBe(true);
    expect(removeActor).toHaveBeenNthCalledWith(1, scene.actor);
    expect(removeActor).toHaveBeenNthCalledWith(2, scene.profileLineActor);
    expect(scene.actorAdded).toBe(false);
    expect(scene.profileLineActorAdded).toBe(false);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('does not render when the scene is already stale', () => {
    const render = vi.fn();
    const scene = {
      actor: {},
      actorAdded: false,
      profileLineActor: {},
      profileLineActorAdded: false,
      genericRenderWindow: {
        getRenderer: () => ({ removeActor: vi.fn() }),
        getRenderWindow: () => ({ render }),
      },
    };

    expect(detachStaleFieldActors(scene)).toBe(false);
    expect(render).not.toHaveBeenCalled();
  });
});
