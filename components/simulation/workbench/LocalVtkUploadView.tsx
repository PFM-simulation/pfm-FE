'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FileUp, FolderOpen, Upload } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { LocalVtkScene } from '@/components/simulation/viewer/LocalVtkScene';
import { useLocalVtkUpload } from './useLocalVtkUpload';
import styles from './LocalVtkUploadView.module.css';

interface LocalVtkUploadViewProps {
  active: boolean;
}

/** Desktop-only file picker and vtk.js surface. */
export function LocalVtkUploadView({ active }: LocalVtkUploadViewProps) {
  const { t } = useOptionalLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const { geometry, isLoading, error, selectFiles } = useLocalVtkUpload();
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => { folderInputRef.current?.setAttribute('webkitdirectory', ''); }, []);
  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    void selectFiles(event.target.files || []);
    event.target.value = '';
    setRenderError(null);
  };
  const dropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void selectFiles(event.dataTransfer.files);
    setRenderError(null);
  };
  const message = error || renderError;

  return (
    <div className={styles.root} data-local-vtk-upload="true">
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <strong>{t('simulation2.tabs.vtkUpload')}</strong>
          <span>{geometry.length ? geometry.map(item => item.name).join(', ') : t('simulation2.vtkUpload.description')}</span>
        </div>
        <div className={styles.actions}>
          <button type="button" onClick={() => fileInputRef.current?.click()}><FileUp size={16} />{t('simulation2.vtkUpload.selectFiles')}</button>
          <button type="button" onClick={() => folderInputRef.current?.click()}><FolderOpen size={16} />{t('simulation2.vtkUpload.selectFolder')}</button>
        </div>
        <input ref={fileInputRef} type="file" accept=".vtk,.pvtk" multiple hidden onChange={chooseFiles} aria-label={t('simulation2.vtkUpload.selectFiles')} />
        <input ref={folderInputRef} type="file" multiple hidden onChange={chooseFiles} aria-label={t('simulation2.vtkUpload.selectFolder')} />
      </header>
      <div
        className={styles.stage}
        data-dragging={isDragging ? 'true' : 'false'}
        onDragEnter={event => { event.preventDefault(); setIsDragging(true); }}
        onDragOver={event => event.preventDefault()}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }}
        onDrop={dropFiles}
      >
        {geometry.length > 0 && <LocalVtkScene geometry={geometry} active={active} onError={setRenderError} />}
        {geometry.length === 0 && <div className={styles.empty}><Upload size={32} /><strong>{t('simulation2.vtkUpload.emptyTitle')}</strong><span>{t('simulation2.vtkUpload.emptyDescription')}</span></div>}
        {isLoading && <div className={styles.overlay} role="status">{t('simulation2.vtkUpload.loading')}</div>}
        {isDragging && <div className={styles.dropOverlay}>{t('simulation2.vtkUpload.drop')}</div>}
      </div>
      <footer className={styles.status} role="status" aria-live="polite">
        <span className={message ? styles.error : undefined}>{message || (geometry.length ? t('simulation2.vtkUpload.ready') : t('simulation2.vtkUpload.formatHint'))}</span>
      </footer>
    </div>
  );
}
