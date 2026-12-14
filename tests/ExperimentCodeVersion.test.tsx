import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExperimentCodeVersionImport } from '@/components/pages/simulation/feedback/ExperimentCodeVersionImport';
import { formatRecordedSolverVersion, parseRecordedSolverVersion, readRecordedSolverVersion } from '@/components/pages/simulation/feedback/experimentCodeVersion';
import { validateBoardValues } from '@/components/pages/simulation/feedback/feedbackBoardModel';
import { useExperimentFilePicker } from '@/components/pages/simulation/feedback/useExperimentFilePicker';
import { useFeedbackEditor } from '@/components/pages/simulation/feedback/useFeedbackEditor';
import type { FeedbackForm } from '@/lib/api/feedbackForms';

const commit = 'c'.repeat(40);
const stamp = '2026-12-15T00:00:00Z';
const form: FeedbackForm = { boardKind: 'experiment', formId: 'form', folderId: 'folder', name: '실험',
  description: null, allowedRoles: ['USER'], createdBy: 'user', updatedBy: 'user', createdAt: stamp, updatedAt: stamp,
  columns: ['제목', '내용', '코드 버전', '첨부파일'].map((name, i) => ({ columnId: String(i), name,
    dataType: i === 3 ? 'file' : 'text', description: null, isRequired: i < 2, displayOrder: i,
    createdAt: stamp, updatedAt: stamp })) };
const log = (revision = commit) => `commit ${revision}\nAuthor: Example\nDate: example\n\n    message\n`;
const manifest = (revision = commit, dirty = false) => JSON.stringify({ files: {
  'main.exe': { git_commit: revision, git_dirty: dirty, sha256: 'b'.repeat(64), sources_sha256: 'd'.repeat(64) },
  'tdb-reader.exe': { git_commit: 'a'.repeat(40), sha256: 'e'.repeat(64) },
} });
function file(name: string, content: string): File {
  const result = new File([content], name);
  Object.defineProperty(result, 'text', { configurable: true, value: async () => content });
  return result;
}

afterEach(cleanup);

describe('result board execution code version', () => {
  it('records the full build commit, executable digest and dirty state without host or compiler paths', () => {
    const value = formatRecordedSolverVersion(parseRecordedSolverVersion('build_manifest.json', manifest(commit, true)));
    expect(value).toContain(commit);
    expect(value).toContain('b'.repeat(64));
    expect(value).toContain('d'.repeat(64));
    expect(value).toContain('수정 있음');
    expect(value).not.toContain('a'.repeat(40));
  });

  it('imports git-log and simulation metadata files without claiming missing dirty-state evidence', () => {
    const version = parseRecordedSolverVersion('repo_version.txt', log());
    expect(formatRecordedSolverVersion(version)).toContain('작업 트리: 기록 없음');
    expect(parseRecordedSolverVersion('simulation_metadata.json', JSON.stringify({ code_info: { git_commit: commit } })).commit).toBe(commit);
  });

  it.each(['', 'commit unknown', log() + log('e'.repeat(40))])('rejects missing or ambiguous versions instead of using the current solver commit', content => {
    expect(() => parseRecordedSolverVersion('repo_version.txt', content)).toThrow();
  });

  it.each(['{}', '{', JSON.stringify({ files: { 'main.exe': { git_commit: commit } } }),
    JSON.stringify({ code_info: { git_commit: 'unknown' } })])('rejects malformed version JSON %s', content => {
    expect(() => parseRecordedSolverVersion('build_manifest.json', content)).toThrow();
  });

  it('refuses conflicting run records and accepts mutually consistent files', async () => {
    await expect(readRecordedSolverVersion([file('repo_version.txt', log()), file('build_manifest.json', manifest('e'.repeat(40)))])).rejects.toThrow('서로 다른 실행');
    const value = await readRecordedSolverVersion([file('repo_version.txt', log()), file('build_manifest.json', manifest())]);
    expect(value).toContain('출처: build_manifest.json');
    expect(await readRecordedSolverVersion([file('AA_PFM_input.TXT', 'NPHAT=2')])).toBeNull();
    const oversized = file('repo_version.txt', log());
    Object.defineProperty(oversized, 'size', { value: 256 * 1024 + 1 });
    await expect(readRecordedSolverVersion([oversized])).rejects.toThrow('256KiB');
  });

  it.each(['desktop', 'mobile'])('shows the recorded version before applying it in the shared %s editor', async () => {
    const onApply = vi.fn();
    render(<ExperimentCodeVersionImport disabled={false} onApply={onApply} />);
    fireEvent.change(screen.getByLabelText('코드 버전 파일에서 가져오기'), { target: { files: [file('repo_version.txt', log())] } });
    const apply = await screen.findByRole('button', { name: '확인한 코드 버전 적용' });
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith(expect.stringContaining(commit));
  });

  it('requires a version record only for a new experiment and preserves explicitly unknown legacy records', () => {
    const values = { '0': '제목', '1': '내용', '2': '', '3': '[]' };
    expect(() => validateBoardValues(form, values, true)).toThrow('코드 버전');
    expect(validateBoardValues(form, values)).toEqual(values);
    expect(validateBoardValues(form, { ...values, '2': '확인 불가: 과거 실행에 버전 기록이 없음' }, true)['2']).toContain('확인 불가');
    expect(validateBoardValues({ ...form, boardKind: 'feedback' }, values, true)).toEqual(values);
  });

  it('places folder version metadata in the existing text cell instead of uploading it as a result attachment', async () => {
    let values: Record<string, string> = {};
    const upload = vi.fn(async () => ['result-file']);
    const editor = { values, pending: false, beginDraftImport: () => true, endDraftImport: vi.fn(), setValues: (update: (current: Record<string, string>) => Record<string, string>) => { values = update(values); },
      attachments: { upload, pending: false, error: null } } as unknown as ReturnType<typeof useFeedbackEditor>;
    const { result } = renderHook(() => useExperimentFilePicker(form, editor));
    const resultFile = file('result.pptx', 'presentation');
    await act(async () => { await result.current.add([resultFile, file('repo_version.txt', log())]); });
    expect(upload).toHaveBeenCalledWith([resultFile], 0);
    expect(values['2']).toContain(commit);
    expect(values['3']).toBe('["result-file"]');
  });

  it('keeps the draft open and prevents submission while a folder version file is still being read', async () => {
    let finishRead!: (content: string) => void;
    const source = file('repo_version.txt', log());
    Object.defineProperty(source, 'text', { configurable: true, value: () => new Promise<string>(resolve => { finishRead = resolve; }) });
    const onClose = vi.fn();
    const { result } = renderHook(() => {
      const editor = useFeedbackEditor(form, { kind: 'post' }, vi.fn(), onClose);
      return { editor, picker: useExperimentFilePicker(form, editor) };
    });
    let pending!: Promise<void>;
    act(() => { pending = result.current.picker.add([source]); });
    expect(result.current.editor.pending).toBe(true);
    await act(async () => { await result.current.editor.save(); await result.current.editor.close(); });
    expect(result.current.editor.error).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => { finishRead(log()); await pending; });
    expect(result.current.editor.values['2']).toContain(commit);
    expect(result.current.editor.pending).toBe(false);
  });
});
