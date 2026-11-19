'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ChevronLeft, ChevronRight, FileUp, FolderOpen, Pause, Play, Upload } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { LocalVtkScene } from '@/components/simulation/viewer/LocalVtkScene';
import { localVtkFieldKey } from '@/components/simulation/viewer/localVtkSeries';
import { useResultImport, type ImportedResultNavigation } from './useResultImport';
import { useLocalVtkUpload } from './useLocalVtkUpload';
import { ResultArchiveRestore } from '../archive/ResultArchiveRestore';
import styles from './LocalVtkUploadView.module.css';

interface LocalVtkUploadViewProps { active: boolean; sessionId?: string | null; onImported?: (result: ImportedResultNavigation) => void; }

/** Desktop and touch-friendly controls; file/frame lifecycle belongs to the feature hook. */
export function LocalVtkUploadView({ active, sessionId, onImported }: LocalVtkUploadViewProps) {
  const { t } = useOptionalLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const state = useLocalVtkUpload(active);
  const [isDragging, setIsDragging] = useState(false);
  const { geometry, series, frameIndex, fields, fieldKey, selectedField, component, isLoading, error, selectFiles } = state;
  const persistence = useResultImport({ series, sessionId, onImported });
  const frame = series.frames[frameIndex];
  useEffect(() => { folderInputRef.current?.setAttribute('webkitdirectory', ''); }, []);
  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    void selectFiles(event.target.files || []); event.target.value = '';
  };
  const dropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault(); setIsDragging(false); void selectFiles(event.dataTransfer.files);
  };
  const range = state.range;

  return (
    <div className={styles.root} data-local-vtk-upload="true">
      <ResultArchiveRestore onImported={onImported} />
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <strong>{t('simulation2.tabs.vtkUpload')}</strong>
          <span title={frame?.name}>{frame?.name || t('simulation2.vtkUpload.description')}</span>
        </div>
        <div className={styles.actions}>
          <button type="button" disabled={persistence.saving} onClick={() => fileInputRef.current?.click()}><FileUp size={16} />{t('simulation2.vtkUpload.selectFiles')}</button>
          <button type="button" disabled={persistence.saving} onClick={() => folderInputRef.current?.click()}><FolderOpen size={16} />{t('simulation2.vtkUpload.selectFolder')}</button>
        </div>
        <input ref={fileInputRef} type="file" accept=".vtk,.pvtk,.vtr,.pvtr" multiple hidden onChange={chooseFiles} aria-label={t('simulation2.vtkUpload.selectFiles')} />
        <input ref={folderInputRef} type="file" multiple hidden onChange={chooseFiles} aria-label={t('simulation2.vtkUpload.selectFolder')} />
      </header>
      {frame && <div className={styles.controls}>
        <label>{t('simulation2.vtkUpload.field')}
          <select aria-label={t('simulation2.vtkUpload.field')} value={fieldKey} onChange={event => state.selectField(event.target.value)} disabled={!fields.length || isLoading}>
            {!fields.length && <option value="">{t('simulation2.vtkUpload.geometryOnly')}</option>}
            {fields.map(field => <option key={localVtkFieldKey(field)} value={localVtkFieldKey(field)}>{field.name} · {t('simulation2.vtkUpload.' + field.association)}</option>)}
          </select>
        </label>
        {selectedField && selectedField.components > 1 && <label>{t('simulation2.vtkUpload.component')}
          <select aria-label={t('simulation2.vtkUpload.component')} value={component} onChange={event => state.selectComponent(Number(event.target.value))}>
            {Array.from({ length: selectedField.components }, (_, index) => <option key={index} value={index}>{index + 1}</option>)}
          </select>
        </label>}
        {series.canCombineFiles && <label>{t('simulation2.vtkUpload.grouping')}
          <select aria-label={t('simulation2.vtkUpload.grouping')} value={state.combined ? 'pieces' : 'frames'} disabled={isLoading} onChange={event => { void state.setCombined(event.target.value === 'pieces'); }}>
            <option value="frames">{t('simulation2.vtkUpload.separateFrames')}</option>
            <option value="pieces">{t('simulation2.vtkUpload.combinedPieces')}</option>
          </select>
        </label>}
        {range && <output className={styles.range} data-vtk-scalar-range={range.join(',')} title={range.join(' – ')}>
          {t('simulation2.vtkUpload.range')}: {range.map(value => Number(value.toPrecision(6))).join(' – ')}
        </output>}
      </div>}
      {frame && <div className={styles.controls}>
        <button type="button" disabled={!persistence.supported || persistence.saving || isLoading} onClick={() => void persistence.save()}>
          {t(persistence.saving ? 'simulation2.vtkUpload.saving' : persistence.saved ? 'simulation2.vtkUpload.openSaved' : 'simulation2.vtkUpload.saveAnalyze')}
        </button>
        <span>{t(persistence.supported ? 'simulation2.vtkUpload.saveHint' : 'simulation2.vtkUpload.xmlSaveHint')}</span>
      </div>}
      {persistence.error && <p className={styles.error} role="alert">{persistence.error}</p>}
      {state.omittedFields && <p className={styles.status}>{t('simulation2.vtkUpload.omittedFields')}</p>}
      {series.frames.length > 1 && <nav className={styles.timeline} aria-label={t('simulation2.vtkUpload.timeline')}>
        <button type="button" disabled={isLoading || frameIndex === 0} onClick={() => { void state.selectFrame(frameIndex - 1); }} aria-label={t('simulation2.vtkUpload.previous')}><ChevronLeft size={18} /></button>
        <button type="button" disabled={isLoading} onClick={state.togglePlayback} aria-label={t(state.isPlaying ? 'simulation2.vtkUpload.pause' : 'simulation2.vtkUpload.play')}>{state.isPlaying ? <Pause size={18} /> : <Play size={18} />}</button>
        <input type="range" min={0} max={series.frames.length - 1} value={frameIndex} disabled={isLoading} onChange={event => { void state.selectFrame(Number(event.target.value)); }} aria-label={t('simulation2.vtkUpload.frame')} />
        <button type="button" disabled={isLoading || frameIndex === series.frames.length - 1} onClick={() => { void state.selectFrame(frameIndex + 1); }} aria-label={t('simulation2.vtkUpload.next')}><ChevronRight size={18} /></button>
        <span data-vtk-frame-position={frameIndex}>{frameIndex + 1} / {series.frames.length}</span>
      </nav>}
      <div className={styles.stage} data-dragging={isDragging ? 'true' : 'false'}
        onDragEnter={event => { event.preventDefault(); setIsDragging(true); }}
        onDragOver={event => event.preventDefault()}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }}
        onDrop={dropFiles}>
        {geometry.length > 0 && <LocalVtkScene geometry={geometry} datasetVersion={state.datasetVersion} active={active} fieldKey={fieldKey} component={component} onError={state.sceneError} onReady={state.sceneReady} />}
        {geometry.length === 0 && <div className={styles.empty}><Upload size={32} /><strong>{t('simulation2.vtkUpload.emptyTitle')}</strong><span>{t('simulation2.vtkUpload.emptyDescription')}</span></div>}
        {(isLoading || (geometry.length > 0 && !state.renderReady && !error)) && <div className={styles.overlay} role="status">{t(isLoading ? 'simulation2.vtkUpload.loading' : 'simulation2.vtkUpload.rendering')}</div>}
        {isDragging && <div className={styles.dropOverlay}>{t('simulation2.vtkUpload.drop')}</div>}
      </div>
      <footer className={styles.status} role="status" aria-live="polite">
        <span className={error ? styles.error : undefined}>
          {error || (frame ? (state.physicalTime === null ? t(state.inconsistentTime ? 'simulation2.vtkUpload.inconsistentTime' : 'simulation2.vtkUpload.frameTimeHint') : t('simulation2.vtkUpload.sourceTime') + ': ' + state.physicalTime) : t('simulation2.vtkUpload.formatHint'))}
        </span>
      </footer>
    </div>
  );
}
