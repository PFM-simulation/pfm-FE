export interface VtkFieldTransitionScene<TActor> {
  actor: TActor;
  actorAdded: boolean;
  profileLineActor: TActor;
  profileLineActorAdded: boolean;
  genericRenderWindow: {
    getRenderer: () => {
      removeActor: (actor: TActor) => void;
    };
    getRenderWindow: () => {
      render: () => void;
    };
  };
}

export function detachStaleFieldActors<TActor>(
  scene: VtkFieldTransitionScene<TActor> | null,
): boolean {
  if (!scene) return false;

  const renderer = scene.genericRenderWindow.getRenderer();
  let detached = false;
  if (scene.actorAdded) {
    renderer.removeActor(scene.actor);
    scene.actorAdded = false;
    detached = true;
  }
  if (scene.profileLineActorAdded) {
    renderer.removeActor(scene.profileLineActor);
    scene.profileLineActorAdded = false;
    detached = true;
  }
  if (detached) {
    scene.genericRenderWindow.getRenderWindow().render();
  }

  return detached;
}
