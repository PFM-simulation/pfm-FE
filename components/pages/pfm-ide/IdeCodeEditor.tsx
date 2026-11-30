'use client';

import { useMemo, type KeyboardEvent } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';

interface IdeCodeEditorProps {
  path: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
}

export function IdeCodeEditor({ path, value, onChange, onSave }: IdeCodeEditorProps) {
  const extensions = useMemo(() => {
    if (/\.(py|pyi)$/i.test(path)) return [python()];
    if (/\.(c|cc|cpp|cxx|h|hpp)$/i.test(path)) return [cpp()];
    if (/\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(path)) return [javascript({ jsx: true, typescript: /\.(ts|tsx)$/i.test(path) })];
    return [];
  }, [path]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onSave();
    }
  };

  return <div className="h-full overflow-auto" onKeyDown={onKeyDown}>
    <CodeMirror value={value} onChange={onChange} extensions={extensions} theme="dark" height="100%" basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: true }} />
  </div>;
}
