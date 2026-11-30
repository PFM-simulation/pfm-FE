/** 실제 IDE view/hook에 결정적 API 응답만 연결하는 브라우저 검증 surface. */
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { PythonIdeWorkspaceView } from '@/components/pages/pfm-ide/PythonIdeWorkspaceView';
import { pythonIdeApi, type PythonIdeJob } from '@/lib/api/pythonIde';
import './PythonIdeBrowserSurface.css';

const file = { fileId: 'file', workspaceId: 'workspace', path: 'main.py', content: 'print("hello cluster")', revision: 1, createdAt: '', updatedAt: '' };
let current: PythonIdeJob | null = null;
pythonIdeApi.listWorkspaces = async () => ({ items: [{ workspaceId: 'workspace', name: 'Lab execution check', createdAt: '', updatedAt: '' }] });
pythonIdeApi.listFiles = async () => ({ items: [file] });
pythonIdeApi.latestJob = async () => { if (!current) throw new Error('No fixture execution yet'); return current; };
pythonIdeApi.submitJob = async (_, selected, mode) => {
  current = { jobId: 'job', workspaceId: 'workspace', state: mode === 'compile' ? 'succeeded' : 'running', mode,
    entryPath: selected.path, createdAt: '', startedAt: '', finishedAt: null, node: 'i001', exitCode: null,
    elapsedSeconds: null, output: mode === 'compile' ? 'Python syntax check passed\n' : 'hello cluster\n',
    outputTruncated: false, message: null };
  return current;
};
pythonIdeApi.getJob = async () => current!;
pythonIdeApi.stopJob = async () => (current = { ...current!, state: 'cancelled' });
createRoot(document.getElementById('root')!).render(<LanguageProvider><PythonIdeWorkspaceView /></LanguageProvider>);
