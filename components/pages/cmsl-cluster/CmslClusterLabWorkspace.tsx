'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleStop,
  Database,
  FileBox,
  FileCode2,
  FolderOpen,
  Gauge,
  KeyRound,
  LockKeyhole,
  MailCheck,
  Pause,
  Play,
  RefreshCw,
  Server,
  Settings2,
  ShieldCheck,
} from 'lucide-react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useVtkCachePreferences } from '@/components/simulation/viewer/useVtkCachePreferences';
import { getVtkCacheWindowCapacity } from '@/components/simulation/viewer/vtkCachePreferences';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AuthUser } from '@/lib/auth';
import styles from './CmslCluster.module.css';

type SshMockState = 'disconnected' | 'code-sent' | 'connected';
type ExperimentMockState = 'idle' | 'running' | 'stopped';
type VisualizationMode = 'timeline' | 'single-file';

interface CmslClusterLabWorkspaceProps {
  user: AuthUser;
}

const outputFolders = [
  '/home/cmsl/runs/al-si-directional/outputs',
  '/home/cmsl/runs/ni-al-seed/outputs',
  '/home/cmsl/archive/2026-08-04/outputs',
];

const outputFiles = [
  'phase_000000.pvtr',
  'phase_000080.pvtr',
  'phase_000160.pvtr',
  'phase_000240.pvtr',
  'phase_000320.pvtr',
  'phase_000400.pvtr',
];

const cacheIntervalOptions = Array.from({ length: 10 }, (_, index) => String(index + 1));
const cacheMultiplierOptions = Array.from({ length: 11 }, (_, index) => String(index));

function MockBadge() {
  const { t } = useLanguage();

  return <span className={styles.labMockBadge}>{t('cluster.lab.mockBadge')}</span>;
}

export function CmslClusterLabWorkspace({ user }: CmslClusterLabWorkspaceProps) {
  const { t } = useLanguage();
  const [sshHost, setSshHost] = useState('lab-gpu-01.cmsl.local');
  const [sshUsername, setSshUsername] = useState('');
  const [sshPassword, setSshPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [sshState, setSshState] = useState<SshMockState>('disconnected');
  const [experimentState, setExperimentState] = useState<ExperimentMockState>('idle');
  const [selectedFolder, setSelectedFolder] = useState(outputFolders[0]);
  const [selectedFile, setSelectedFile] = useState(outputFiles[4]);
  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>('timeline');
  const [timestepIndex, setTimestepIndex] = useState(4);
  const [isPlaying, setIsPlaying] = useState(false);
  const {
    preferences: cachePreferences,
    setInterval,
    setMultiplier,
  } = useVtkCachePreferences();

  const selectedTimelineFile = outputFiles[timestepIndex];
  const activeVisualizationFile = visualizationMode === 'timeline'
    ? selectedTimelineFile
    : selectedFile;
  const cacheCapacity = useMemo(
    () => getVtkCacheWindowCapacity(cachePreferences),
    [cachePreferences],
  );
  const canConnect = sshState === 'code-sent'
    && sshHost.trim().length > 0
    && sshUsername.trim().length > 0
    && sshPassword.length > 0
    && /^\d{6}$/.test(verificationCode);
  const isConnected = sshState === 'connected';

  const sendVerificationCode = () => {
    setSshState('code-sent');
  };

  const connectSshMock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canConnect) return;

    setSshState('connected');
    setSshPassword('');
    setVerificationCode('');
  };

  const startExperimentMock = () => {
    if (!isConnected) return;
    setExperimentState('running');
  };

  const stopExperimentMock = () => {
    setExperimentState('stopped');
    setIsPlaying(false);
  };

  const moveTimestep = (offset: number) => {
    setTimestepIndex(current => Math.min(Math.max(current + offset, 0), outputFiles.length - 1));
  };

  return (
    <main className={`${styles.generatorPage} ${styles.labPage}`}>
      <div className={styles.labShell} data-mock-contract="ssh-output-vtk">
        <header className={styles.labHeader}>
          <div>
            <div className={styles.labEyebrow}>
              <ShieldCheck aria-hidden="true" />
              {t('cluster.lab.elevatedOnly')}
            </div>
            <div className={styles.labTitleRow}>
              <h1>{t('cluster.lab.title')}</h1>
              <MockBadge />
            </div>
            <p>{t('cluster.lab.subtitle')}</p>
          </div>
          <div className={styles.labHeaderActions}>
            <span className={styles.labIdentity}>
              <MailCheck aria-hidden="true" />
              <span>{user.email}</span>
              <strong>{user.role}</strong>
            </span>
            <Button asChild variant="outline" size="sm" className={styles.secondaryButton}>
              <Link href="/cmsl-cluster"><ArrowLeft aria-hidden="true" />{t('cluster.lab.backToGenerator')}</Link>
            </Button>
          </div>
        </header>

        <div className={styles.labIntegrationNotice} role="note">
          <LockKeyhole aria-hidden="true" />
          <p><strong>{t('cluster.lab.contractPendingTitle')}</strong>{t('cluster.lab.contractPending')}</p>
        </div>

        <ol className={styles.labPipeline} aria-label={t('cluster.lab.workflowLabel')}>
          {[
            [MailCheck, t('cluster.lab.stepVerify')],
            [KeyRound, t('cluster.lab.stepSsh')],
            [Settings2, t('cluster.lab.stepConfigure')],
            [Play, t('cluster.lab.stepRun')],
            [FolderOpen, t('cluster.lab.stepOutputs')],
            [BarChart3, t('cluster.lab.stepVisualize')],
          ].map(([Icon, label], index) => (
            <li key={String(label)} data-active={index === 0 || (index > 0 && isConnected) ? 'true' : 'false'}>
              <span><Icon aria-hidden="true" /></span>
              <small>{String(index + 1).padStart(2, '0')}</small>
              <strong>{String(label)}</strong>
            </li>
          ))}
        </ol>

        <div className={styles.labGrid}>
          <section className={styles.labColumn} aria-label={t('cluster.lab.connectionRegion')}>
            <div className={styles.labSectionHeading}>
              <div><KeyRound aria-hidden="true" /><span><small>01</small><strong>{t('cluster.lab.sshTitle')}</strong></span></div>
              <span className={isConnected ? styles.labStatusConnected : styles.labStatusIdle}>
                {isConnected ? t('cluster.lab.connected') : t('cluster.lab.disconnected')}
              </span>
            </div>

            <form className={styles.labForm} onSubmit={connectSshMock}>
              <div className={styles.labField}>
                <Label htmlFor="cluster-lab-host">{t('cluster.lab.host')}</Label>
                <Input id="cluster-lab-host" value={sshHost} onChange={event => setSshHost(event.target.value)} disabled={isConnected} />
              </div>
              <div className={styles.labField}>
                <Label htmlFor="cluster-lab-username">{t('cluster.lab.sshAccount')}</Label>
                <Input id="cluster-lab-username" value={sshUsername} onChange={event => setSshUsername(event.target.value)} autoComplete="off" disabled={isConnected} />
              </div>
              <div className={styles.labField}>
                <Label htmlFor="cluster-lab-password">{t('cluster.lab.sshPassword')}</Label>
                <Input id="cluster-lab-password" type="password" value={sshPassword} onChange={event => setSshPassword(event.target.value)} autoComplete="off" disabled={isConnected} />
              </div>
              <div className={styles.labField}>
                <Label htmlFor="cluster-lab-email">{t('cluster.lab.verifiedEmail')}</Label>
                <div className={styles.labInlineControl}>
                  <Input id="cluster-lab-email" value={user.email ?? ''} readOnly />
                  <Button type="button" variant="outline" className={styles.secondaryButton} onClick={sendVerificationCode} disabled={isConnected || !user.email}>
                    {sshState === 'code-sent' ? t('cluster.lab.resendCode') : t('cluster.lab.sendCode')}
                  </Button>
                </div>
              </div>
              <div className={styles.labField}>
                <Label htmlFor="cluster-lab-code">{t('cluster.lab.verificationCode')}</Label>
                <Input
                  id="cluster-lab-code"
                  className={styles.labCodeInput}
                  value={verificationCode}
                  onChange={event => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={sshState !== 'code-sent'}
                />
              </div>
              <Button type="submit" className={styles.primaryButton} disabled={!canConnect}>
                <Server aria-hidden="true" />{t('cluster.lab.connectSsh')}
              </Button>
            </form>

            <div className={styles.labManagementLinks}>
              <div><Database aria-hidden="true" /><span><strong>{t('cluster.lab.parameterTdbTitle')}</strong><small>{t('cluster.lab.parameterTdbReuse')}</small></span></div>
              <Button asChild variant="outline" size="sm" className={styles.secondaryButton}>
                <Link href="/cmsl-cluster">{t('cluster.lab.openGenerator')}</Link>
              </Button>
            </div>

            <div className={styles.labRunCard}>
              <div className={styles.labRunHeader}>
                <span><Gauge aria-hidden="true" /><strong>{t('cluster.lab.experimentTitle')}</strong></span>
                <MockBadge />
              </div>
              <div className={styles.labScriptPath}><FileCode2 aria-hidden="true" /><code>run script.sh</code></div>
              <p>{t('cluster.lab.experimentDescription')}</p>
              <div className={styles.labRunActions}>
                <Button type="button" className={styles.primaryButton} onClick={startExperimentMock} disabled={!isConnected || experimentState === 'running'}>
                  <Play aria-hidden="true" />{t('cluster.lab.startExperiment')}
                </Button>
                <Button type="button" variant="outline" className={styles.secondaryButton} onClick={stopExperimentMock} disabled={experimentState !== 'running'}>
                  <CircleStop aria-hidden="true" />{t('cluster.lab.stopMock')}
                </Button>
              </div>
              <p className={styles.labRunStatus} aria-live="polite" data-state={experimentState}>
                {t(`cluster.lab.runStatus.${experimentState}`)}
              </p>
            </div>
          </section>

          <section className={styles.labOutputColumn} aria-label={t('cluster.lab.outputRegion')}>
            <div className={styles.labSectionHeading}>
              <div><FolderOpen aria-hidden="true" /><span><small>02</small><strong>{t('cluster.lab.outputsTitle')}</strong></span></div>
              <MockBadge />
            </div>
            <div className={styles.labBrowser}>
              <div className={styles.labFolderPane}>
                <div className={styles.labPaneHeader}><span>{t('cluster.lab.outputFolders')}</span><Button type="button" variant="ghost" size="sm" aria-label={t('cluster.lab.refreshFolders')} disabled={!isConnected}><RefreshCw aria-hidden="true" /></Button></div>
                <div className={styles.labFolderPath}>
                  <Label htmlFor="cluster-lab-output-folder">{t('cluster.lab.folderPath')}</Label>
                  <Input id="cluster-lab-output-folder" value={selectedFolder} onChange={event => setSelectedFolder(event.target.value)} disabled={!isConnected} />
                </div>
                <div className={styles.labFileList}>
                  {outputFolders.map(folder => (
                    <button key={folder} type="button" data-selected={selectedFolder === folder ? 'true' : 'false'} onClick={() => setSelectedFolder(folder)} disabled={!isConnected}>
                      <FolderOpen aria-hidden="true" /><span>{folder}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.labFilePane}>
                <div className={styles.labPaneHeader}><span>PVTR</span><small>{outputFiles.length} {t('cluster.lab.files')}</small></div>
                <div className={styles.labFileList}>
                  {outputFiles.map(file => (
                    <button key={file} type="button" data-selected={selectedFile === file ? 'true' : 'false'} onClick={() => setSelectedFile(file)} disabled={!isConnected}>
                      <FileBox aria-hidden="true" /><span>{file}</span><small>12.8 MB</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.labSectionHeading}>
              <div><BarChart3 aria-hidden="true" /><span><small>03</small><strong>{t('cluster.lab.visualizationTitle')}</strong></span></div>
              <span className={styles.labReuseBadge}>{t('cluster.lab.reuseViewer')}</span>
            </div>
            <Tabs value={visualizationMode} onValueChange={value => setVisualizationMode(value as VisualizationMode)} className={styles.labVisualizationTabs}>
              <TabsList className={styles.labVisualizationTabList}>
                <TabsTrigger value="timeline"><Play aria-hidden="true" />{t('cluster.lab.timelineMode')}</TabsTrigger>
                <TabsTrigger value="single-file"><FileBox aria-hidden="true" />{t('cluster.lab.singleFileMode')}</TabsTrigger>
              </TabsList>
              <TabsContent value="timeline" className={styles.labVisualizationContent}>
                <p>{t('cluster.lab.timelineDescription')}</p>
                <div className={styles.labTimelineControls}>
                  <Button type="button" variant="outline" size="icon" onClick={() => moveTimestep(-1)} disabled={timestepIndex === 0} aria-label={t('cluster.lab.previousTimestep')}><ChevronLeft aria-hidden="true" /></Button>
                  <Button type="button" variant="outline" size="icon" onClick={() => setIsPlaying(current => !current)} aria-label={isPlaying ? t('cluster.lab.pause') : t('cluster.lab.play')}>{isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</Button>
                  <input aria-label={t('cluster.lab.timestep')} type="range" min="0" max={outputFiles.length - 1} value={timestepIndex} onChange={event => setTimestepIndex(Number(event.target.value))} />
                  <span>{timestepIndex + 1} / {outputFiles.length}</span>
                  <Button type="button" variant="outline" size="icon" onClick={() => moveTimestep(1)} disabled={timestepIndex === outputFiles.length - 1} aria-label={t('cluster.lab.nextTimestep')}><ChevronRight aria-hidden="true" /></Button>
                </div>
              </TabsContent>
              <TabsContent value="single-file" className={styles.labVisualizationContent}>
                <p>{t('cluster.lab.singleFileDescription')}</p>
                <div className={styles.labSelectedPath}><FileBox aria-hidden="true" /><span>{selectedFolder}/{selectedFile}</span></div>
              </TabsContent>
            </Tabs>

            <div className={styles.labViewerMock} aria-label={t('cluster.lab.viewerMount')}>
              <div className={styles.labViewerScene} aria-hidden="true"><span /><span /><span /></div>
              <div className={styles.labViewerOverlay}>
                <span>{activeVisualizationFile}</span>
                <strong>{t('cluster.lab.viewerMount')}</strong>
                <small>{t('cluster.lab.viewerPending')}</small>
              </div>
            </div>

            <div className={styles.labReuseGrid}>
              <div className={styles.labReuseCard}>
                <div><Settings2 aria-hidden="true" /><strong>{t('cluster.lab.analysisTools')}</strong></div>
                <p>{t('cluster.lab.analysisReuse')}</p>
                <div className={styles.labToolChips}><span>Probe</span><span>Slice</span><span>Line profile</span><span>Export</span></div>
              </div>
              <div className={styles.labReuseCard}>
                <div><Database aria-hidden="true" /><strong>{t('cluster.lab.cacheTitle')}</strong></div>
                <p>{t('cluster.lab.cacheReuse')}</p>
                <div className={styles.labCacheControls}>
                  <Label htmlFor="cluster-lab-cache-interval">{t('simulation2.vtk.cacheInterval')}</Label>
                  <Select value={String(cachePreferences.interval)} onValueChange={value => setInterval(Number(value))}>
                    <SelectTrigger id="cluster-lab-cache-interval"><SelectValue /></SelectTrigger>
                    <SelectContent>{cacheIntervalOptions.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                  </Select>
                  <Label htmlFor="cluster-lab-cache-multiplier">{t('simulation2.vtk.cacheMultiplier')}</Label>
                  <Select value={String(cachePreferences.multiplier)} onValueChange={value => setMultiplier(Number(value))}>
                    <SelectTrigger id="cluster-lab-cache-multiplier"><SelectValue /></SelectTrigger>
                    <SelectContent>{cacheMultiplierOptions.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                  </Select>
                  <span>{t('cluster.lab.cacheCapacity')}: <strong>{cacheCapacity}</strong></span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
