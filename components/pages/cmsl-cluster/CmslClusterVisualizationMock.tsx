'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  FileBox,
  FolderOpen,
  HardDrive,
  KeyRound,
  Play,
} from 'lucide-react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useVtkCachePreferences } from '@/components/simulation/viewer/useVtkCachePreferences';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import { Button } from '@/components/ui/button';
import {
  CMSL_CLUSTER_MOCK_VTK_FILES,
  cmslClusterVtkMockDataSource,
  getCmslClusterMockVtkFile,
} from './cmslClusterVtkMockDataSource';
import styles from './CmslCluster.module.css';

const remoteVtkFiles = CMSL_CLUSTER_MOCK_VTK_FILES;

function preserveMockField() {
  // Every mock file exposes one fixed field. Field switching remains owned by the real result API.
}

interface CmslClusterVisualizationMockProps {
  isConnected: boolean;
  sshUsername: string | null;
  onRequestConnection: () => void;
}

export function CmslClusterVisualizationMock({
  isConnected,
  sshUsername,
  onRequestConnection,
}: CmslClusterVisualizationMockProps) {
  const { t } = useLanguage();
  const {
    preferences: cachePreferences,
    setInterval: setCacheInterval,
    setMultiplier: setCacheMultiplier,
  } = useVtkCachePreferences();
  const [selectedFileName, setSelectedFileName] = useState(remoteVtkFiles[3].fileName);
  const [openedFileName, setOpenedFileName] = useState<string | null>(null);
  const [isVtkReady, setIsVtkReady] = useState(false);
  const selectedFile = useMemo(
    () => remoteVtkFiles.find(file => file.fileName === selectedFileName) ?? remoteVtkFiles[0],
    [selectedFileName],
  );
  const openedFile = useMemo(
    () => openedFileName ? getCmslClusterMockVtkFile(openedFileName) : null,
    [openedFileName],
  );
  const remoteDirectory = `/home/${sshUsername || 'user'}/runs/alsi-directional/outputs`;

  const openSelectedFile = () => {
    if (!isConnected) {
      onRequestConnection();
      return;
    }

    if (openedFileName === selectedFile.fileName) return;

    setIsVtkReady(false);
    setOpenedFileName(selectedFile.fileName);
  };

  return (
    <div className={styles.clusterVisualization} data-mock-contract="ssh-file-vtk">
      <div className={styles.clusterVisualizationHeader}>
        <div>
          <span className={styles.clusterVisualizationEyebrow}>
            <Box aria-hidden="true" />
            {t('cluster.visualization.eyebrow')}
          </span>
          <h2>{t('cluster.visualization.title')}</h2>
          <p>{t('cluster.visualization.description')}</p>
        </div>
        <span
          className={isConnected ? styles.clusterSessionConnected : styles.clusterSessionDisconnected}
          aria-live="polite"
        >
          <span aria-hidden="true" />
          {isConnected ? t('cluster.lab.connected') : t('cluster.lab.disconnected')}
        </span>
      </div>

      <div className={styles.clusterProvenanceStrip} aria-label={t('cluster.visualization.provenance')}>
        <span><KeyRound aria-hidden="true" />{sshUsername || t('cluster.visualization.noSession')}</span>
        <span aria-hidden="true">/</span>
        <span><FolderOpen aria-hidden="true" />{remoteDirectory}</span>
        <span aria-hidden="true">/</span>
        <span><Box aria-hidden="true" />VTK.js</span>
      </div>

      {!isConnected ? (
        <div className={styles.clusterVisualizationEmpty}>
          <div><KeyRound aria-hidden="true" /></div>
          <h3>{t('cluster.visualization.connectTitle')}</h3>
          <p>{t('cluster.visualization.connectDescription')}</p>
          <Button type="button" className={styles.primaryButton} onClick={onRequestConnection}>
            <KeyRound aria-hidden="true" />
            {t('cluster.visualization.connectAction')}
          </Button>
        </div>
      ) : (
        <div className={styles.clusterVisualizationWorkspace}>
          <aside className={styles.clusterRemoteBrowser} aria-label={t('cluster.visualization.remoteFiles')}>
            <div className={styles.clusterRemoteBrowserHeader}>
              <div>
                <HardDrive aria-hidden="true" />
                <span>{t('cluster.visualization.remoteFiles')}</span>
              </div>
            </div>
            <p className={styles.clusterRemotePath}>{remoteDirectory}</p>
            <div className={styles.clusterRemoteFileList} aria-label={t('cluster.visualization.remoteFiles')}>
              {remoteVtkFiles.map(file => (
                <button
                  key={file.fileName}
                  type="button"
                  aria-pressed={selectedFileName === file.fileName}
                  data-selected={selectedFileName === file.fileName ? 'true' : 'false'}
                  onClick={() => setSelectedFileName(file.fileName)}
                >
                  <FileBox aria-hidden="true" />
                  <span><strong>{file.fileName}</strong><small>{file.timestepLabel}</small></span>
                  <small>{file.sizeLabel}</small>
                </button>
              ))}
            </div>
            <div className={styles.clusterRemoteBrowserFooter}>
              <span>{selectedFile.fileName}</span>
              <Button type="button" className={styles.primaryButton} onClick={openSelectedFile}>
                <Play aria-hidden="true" />
                {t('cluster.visualization.openAction')}
              </Button>
            </div>
          </aside>

          <section
            className={styles.clusterVtkMock}
            aria-label={t('cluster.visualization.viewerLabel')}
            data-vtk-viewer-mock="true"
          >
            <div className={styles.clusterVtkMockToolbar}>
              <span><Box aria-hidden="true" />PFM VTK.js</span>
              <small>{isVtkReady ? t('cluster.visualization.loaded') : t('cluster.visualization.waiting')}</small>
            </div>
            {openedFile ? (
              <div className={styles.clusterVtkRenderer}>
                <VtkRequestCacheProvider dataSource={cmslClusterVtkMockDataSource}>
                  <VtkResultViewer
                    key={openedFile.resultId}
                    resultId={openedFile.resultId}
                    fieldName={openedFile.fieldName}
                    fieldsAvailable={[openedFile.fieldName]}
                    onFieldChange={preserveMockField}
                    onFirstTimestepLoaded={() => setIsVtkReady(true)}
                    showViewerChrome={false}
                    fillContainer
                    cachePreferences={cachePreferences}
                    onCacheIntervalChange={setCacheInterval}
                    onCacheMultiplierChange={setCacheMultiplier}
                  />
                </VtkRequestCacheProvider>
              </div>
            ) : (
              <>
                <div className={styles.clusterVtkMockScene} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className={styles.clusterVtkMockOverlay}>
                  <strong>{t('cluster.visualization.selectPrompt')}</strong>
                  <p>{t('cluster.visualization.pendingDescription')}</p>
                </div>
              </>
            )}
            {openedFile && !isVtkReady ? (
              <div className={styles.clusterVtkLoading} role="status">
                <strong>{openedFile.fileName}</strong>
                <span>{t('cluster.visualization.loadedDescription')}</span>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
