/** Solver가 실행 폴더에 기록한 버전만 읽는다. 현재 서버의 최신 버전을 추정하지 않는다. */
export const SOLVER_VERSION_FILENAMES = new Set(['repo_version.txt', 'build_manifest.json', 'simulation_metadata.json']);
export const MAX_SOLVER_VERSION_BYTES = 256 * 1024;

interface RecordedSolverVersion {
  commit: string;
  source: string;
  dirty?: boolean;
  executableSha256?: string;
  sourcesSha256?: string;
  dirtyDiffSha256?: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const digest = (value: unknown, size: number): value is string =>
  typeof value === 'string' && new RegExp(`^[a-f0-9]{${size}}$`, 'i').test(value);

/** 서로 다른 실행·바이너리 기록을 한 버전으로 합치지 않는다. */
export function parseRecordedSolverVersion(filename: string, content: string): RecordedSolverVersion {
  const source = filename.toLowerCase();
  if (!SOLVER_VERSION_FILENAMES.has(source)) throw new Error('repo_version.txt, build_manifest.json 또는 simulation_metadata.json을 선택해 주세요.');
  if (source === 'repo_version.txt') {
    const commits = [...new Set(Array.from(content.matchAll(/^commit\s+([a-f0-9]{40})\s*$/gim), match => match[1].toLowerCase()))];
    if (commits.length !== 1) throw new Error('버전 파일에 단일 Git commit이 없습니다. 해당 실행의 코드 버전을 확인해 주세요.');
    return { commit: commits[0], source };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { throw new Error('코드 버전 JSON 파일을 읽을 수 없습니다.'); }
  if (!isObject(parsed)) throw new Error('코드 버전 파일 형식이 올바르지 않습니다.');
  let entry: unknown;
  if (source === 'build_manifest.json') {
    if (!isObject(parsed.files)) throw new Error('빌드 기록에 실행 파일 정보가 없습니다.');
    const executables = Object.entries(parsed.files).filter(([name]) => /\.exe$/i.test(name) && !/^tdb-reader\.exe$/i.test(name));
    if (executables.length !== 1) throw new Error('빌드 기록에서 해당 Solver 실행 파일 하나를 확인할 수 없습니다.');
    entry = executables[0][1];
  } else {
    entry = parsed.code_info;
  }
  if (!isObject(entry) || !digest(entry.git_commit, 40)) throw new Error('파일에 유효한 전체 Git commit이 없습니다. 버전을 직접 확인해 주세요.');
  if (source === 'build_manifest.json' && !digest(entry.sha256, 64)) throw new Error('빌드 기록에 실행 파일 SHA-256이 없습니다.');
  if (entry.git_dirty !== undefined && typeof entry.git_dirty !== 'boolean') throw new Error('작업 트리 수정 상태 형식이 올바르지 않습니다.');
  return {
    commit: entry.git_commit.toLowerCase(), source,
    ...(typeof entry.git_dirty === 'boolean' ? { dirty: entry.git_dirty } : {}),
    ...(digest(entry.sha256, 64) ? { executableSha256: entry.sha256.toLowerCase() } : {}),
    ...(digest(entry.sources_sha256, 64) ? { sourcesSha256: entry.sources_sha256.toLowerCase() } : {}),
    ...(digest(entry.git_dirty_diff_sha256, 64) ? { dirtyDiffSha256: entry.git_dirty_diff_sha256.toLowerCase() } : {}),
  };
}

export function formatRecordedSolverVersion(version: RecordedSolverVersion): string {
  return [
    `Solver Git commit: ${version.commit}`,
    `작업 트리: ${version.dirty === true ? '수정 있음 (커밋만으로 재현 불가)' : version.dirty === false ? '수정 없음' : '기록 없음'}`,
    `출처: ${version.source} (사용자가 제공한 실행 폴더 기록)`,
    ...(version.executableSha256 ? [`실행 파일 SHA-256: ${version.executableSha256}`] : []),
    ...(version.sourcesSha256 ? [`소스 SHA-256: ${version.sourcesSha256}`] : []),
    ...(version.dirtyDiffSha256 ? [`수정 diff SHA-256: ${version.dirtyDiffSha256}`] : []),
  ].join('\n');
}

/** 파일 크기·서로 다른 실행 기록의 충돌을 검사한 뒤 우선순위가 높은 빌드 기록을 사용한다. */
export async function readRecordedSolverVersion(files: File[]): Promise<string | null> {
  const selected = files.filter(file => SOLVER_VERSION_FILENAMES.has(file.name.toLowerCase()));
  if (!selected.length) return null;
  const versions: RecordedSolverVersion[] = [];
  for (const file of selected) {
    if (!file.size || file.size > MAX_SOLVER_VERSION_BYTES) throw new Error('코드 버전 파일은 1바이트부터 256KiB까지 읽을 수 있습니다.');
    versions.push(parseRecordedSolverVersion(file.name, await file.text()));
  }
  if (new Set(versions.map(version => version.commit)).size !== 1
      || new Set(versions.flatMap(version => version.dirty === undefined ? [] : [version.dirty])).size > 1
      || new Set(versions.flatMap(version => version.executableSha256 ? [version.executableSha256] : [])).size > 1) {
    throw new Error('서로 다른 실행의 코드 버전이 섞여 있습니다. 게시할 실행의 버전 파일을 하나씩 확인해 주세요.');
  }
  const version = versions.find(item => item.source === 'build_manifest.json')
    ?? versions.find(item => item.source === 'simulation_metadata.json') ?? versions[0];
  return formatRecordedSolverVersion(version);
}
