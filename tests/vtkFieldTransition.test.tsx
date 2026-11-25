import { describe, expect, it, vi } from 'vitest';

import { detachStaleFieldActors } from '@/components/simulation/viewer/vtkFieldTransition';

describe('VTK field transition', () => {
  it('removes the profile line when the field becomes stale', () => {
    const lineActor = { id: 'profile-line' };
    const removeActor = vi.fn();
    const render = vi.fn();
    const reset = vi.fn();
    const scene = {
      interactionController: { reset },
      actor: { id: 'field' },
      actorAdded: false,
      profileLineActor: lineActor,
      profileLineActorAdded: true,
      genericRenderWindow: {
        getRenderer: () => ({ removeActor }),
        getRenderWindow: () => ({ render }),
      },
    };

    expect(detachStaleFieldActors(scene)).toBe(true);
    expect(reset).toHaveBeenCalledOnce();
    expect(removeActor).toHaveBeenCalledExactlyOnceWith(lineActor);
    expect(scene.profileLineActorAdded).toBe(false);
    expect(render).toHaveBeenCalledOnce();
  });
});
