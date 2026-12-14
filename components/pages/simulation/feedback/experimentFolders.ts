import type { CreateFeedbackFormBody, FeedbackForm } from '@/lib/api/feedbackForms';

// Each experiment form already owns its own files, posts and standard columns.
// Only explicitly marked forms participate in the hierarchy. Legacy forms stay at the root.
const prefix = 'pfm-experiment-folder:v1:';

export function isExperimentFolder(form: FeedbackForm) {
  return form.boardKind === 'experiment' && !!form.description?.startsWith(prefix);
}

export function experimentFolders(forms: FeedbackForm[]) {
  const folders = forms.filter(isExperimentFolder);
  const byId = new Map(folders.map(form => [form.formId, form]));
  const parents = new Map<string, string | null>();
  for (const folder of folders) {
    const parent = folder.description!.slice(prefix.length);
    parents.set(folder.formId, byId.has(parent) ? parent : null);
  }

  // A missing parent or malformed cycle must not hide the experiments it contains.
  const visited = new Set<string>();
  for (const folder of folders) {
    const branch = new Set<string>();
    let id: string | null = folder.formId;
    while (id && !visited.has(id)) {
      if (branch.has(id)) {
        parents.set(id, null);
        break;
      }
      branch.add(id);
      id = parents.get(id) ?? null;
    }
    for (const item of branch) visited.add(item);
  }

  const path = (id: string | null) => {
    const chain: FeedbackForm[] = [];
    while (id && byId.has(id)) {
      chain.unshift(byId.get(id)!);
      id = parents.get(id) ?? null;
    }
    return chain;
  };
  const children = (id: string | null) => folders.filter(folder => parents.get(folder.formId) === id)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  return { byId, path, children };
}

export function experimentFolderBody(forms: FeedbackForm[], parentId: string | null, input: string): CreateFeedbackFormBody {
  const name = input.trim().normalize('NFC');
  const tree = experimentFolders(forms);
  if (!name || name.length > 200) throw new Error('폴더 이름은 1~200자로 입력해 주세요.');
  if (parentId && !tree.byId.has(parentId)) throw new Error('상위 폴더가 없습니다. 목록을 새로고침해 주세요.');
  if (tree.children(parentId).some(item => item.name.normalize('NFC').toLowerCase() === name.toLowerCase())) {
    throw new Error('현재 위치에 같은 이름의 폴더가 있습니다.');
  }
  return { name, boardKind: 'experiment', description: prefix + (parentId ?? 'root'), allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'] };
}
