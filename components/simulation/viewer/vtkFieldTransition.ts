export interface VtkFieldTransitionScene<TActor> {
  interactionController: { reset: () => void };
  actor: TActor;
  actorAdded: boolean;
  profileLineActor: TActor;
  profileLineActorAdded: boolean;
  profileStartActor: TActor;
  profileStartActorAdded: boolean;
  genericRenderWindow: {
    getRenderer: () => {
      removeActor: (actor: TActor) => void;
    };
    getRenderWindow: () => {
      render: () => void;
    };
  };
}

/** Ends input against the old field before detaching its actors, including cached field swaps. */
export function detachStaleFieldActors<TActor>(
  scene: VtkFieldTransitionScene<TActor> | null,
): boolean {
  if (!scene) return false;

  scene.interactionController.reset();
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
  if (scene.profileStartActorAdded) {
    renderer.removeActor(scene.profileStartActor);
    scene.profileStartActorAdded = false;
    detached = true;
  }
  if (detached) {
    scene.genericRenderWindow.getRenderWindow().render();
  }

  return detached;
}
