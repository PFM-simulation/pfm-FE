'use client';

type WorkbenchTutorialPromptStatus = 'pending' | 'handled';

interface WorkbenchTutorialPromptPayload {
  version: 1;
  status: WorkbenchTutorialPromptStatus;
}

const WORKBENCH_TUTORIAL_PROMPT_STORAGE_KEY = 'pfm-workbench-tutorial-prompt-v1';

function writeWorkbenchTutorialPromptStatus(status: WorkbenchTutorialPromptStatus): void {
  if (typeof window === 'undefined') return;

  const payload: WorkbenchTutorialPromptPayload = {
    version: 1,
    status,
  };

  try {
    window.localStorage.setItem(
      WORKBENCH_TUTORIAL_PROMPT_STORAGE_KEY,
      JSON.stringify(payload),
    );
  } catch {
    // Storage restrictions must not prevent access to the simulation workbench.
  }
}

/** Claims the first desktop tutorial offer and keeps it pending until the user answers. */
export function shouldShowWorkbenchTutorialPrompt(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const serialized = window.localStorage.getItem(WORKBENCH_TUTORIAL_PROMPT_STORAGE_KEY);
    if (serialized) {
      const parsed: unknown = JSON.parse(serialized);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const candidate = parsed as Partial<WorkbenchTutorialPromptPayload>;
        if (candidate.version === 1 && candidate.status === 'handled') return false;
        if (candidate.version === 1 && candidate.status === 'pending') return true;
      }
    }

    writeWorkbenchTutorialPromptStatus('pending');
    return true;
  } catch {
    return true;
  }
}

/** Records either tutorial start or dismissal so the automatic offer is shown only once. */
export function markWorkbenchTutorialPromptHandled(): void {
  writeWorkbenchTutorialPromptStatus('handled');
}
