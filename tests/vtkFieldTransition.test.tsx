import { describe, expect, it, vi } from 'vitest';

import { detachStaleFieldActors } from '@/components/simulation/viewer/vtkFieldTransition';

describe('VTK field transition', () => {
  it('removes the profile start marker when the field becomes stale', () => {
    const startActor = { id: 'profile-start' };
    const removeActor = vi.fn();
    const render = vi.fn();
    const reset = vi.fn();
    const scene = {
      interactionController: { reset },
      actor: { id: 'field' },
      actorAdded: false,
      profileLineActor: { id: 'profile-line' },
      profileLineActorAdded: false,
      profileStartActor: startActor,
      profileStartActorAdded: true,
      genericRenderWindow: {
        getRenderer: () => ({ removeActor }),
        getRenderWindow: () => ({ render }),
      },
    };

    expect(detachStaleFieldActors(scene)).toBe(true);
    expect(reset).toHaveBeenCalledOnce();
    expect(removeActor).toHaveBeenCalledExactlyOnceWith(startActor);
    expect(scene.profileStartActorAdded).toBe(false);
    expect(render).toHaveBeenCalledOnce();
  });
});
