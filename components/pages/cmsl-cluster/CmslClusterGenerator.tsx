'use client';

import Link from 'next/link';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Atom,
  BarChart3,
  Boxes,
  CircleDotDashed,
  Cloud,
  Copy,
  Database,
  FileOutput,
  FileText,
  FlaskConical,
  FolderOpen,
  Grid3X3,
  GripHorizontal,
  GripVertical,
  Info,
  Network,
  Package,
  Save,
  Snowflake,
  Thermometer,
  Waves,
} from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { Textarea } from '@/components/ui/textarea';
import { claimAuthSessionFlag, type AuthUser } from '@/lib/auth';
import { canAccessLabServerWorkspace } from '@/lib/permissions/labServerAccess';
import { CmslClusterSshSessionDialog } from './CmslClusterSshSessionDialog';
import type { CmslClusterSshSessionIdentity } from './CmslClusterSshSessionDialog';
import { CmslClusterVisualizationMock } from './CmslClusterVisualizationMock';
import styles from './CmslCluster.module.css';

type ClusterTab =
  | 'thermo'
  | 'elements'
  | 'phases'
  | 'process'
  | 'domain'
  | 'phase-field'
  | 'nucleation'
  | 'diffusion'
  | 'anisotropy'
  | 'output'
  | 'batch'
  | 'visualization'
  | 'remote';

type ClusterWorkspaceResizeEdge = 'left' | 'right' | 'height';

interface ClusterWorkspaceResizeDrag {
  edge: ClusterWorkspaceResizeEdge;
  pointerId: number;
  startX: number;
  startY: number;
  startValue: number;
}

type ClusterGeneratorShellStyle = CSSProperties & {
  '--cluster-workbench-height'?: string;
};

type ClusterWorkspaceStyle = CSSProperties & {
  '--cluster-workspace-left-expansion': string;
  '--cluster-workspace-right-expansion': string;
};

interface ClusterDraft {
  elements: string;
  siliconWeightPercent: string;
  phases: string;
  matrixPhase: string;
  temperatureMin: string;
  temperatureMax: string;
  temperaturePoint: string;
  coolingRate: string;
  startTemperature: string;
  gridX: string;
  gridY: string;
  gridZ: string;
  gridSpacing: string;
  mpiX: string;
  mpiY: string;
  mpiZ: string;
  boundaryCondition: string;
  interfaceWidth: string;
  interfaceNoise: string;
  anisotropyFactor: string;
  nfold: string;
  outputInterval: string;
  batchName: string;
  batchDirectory: string;
  remoteHost: string;
  remoteUser: string;
  isVmAlLocked: boolean;
  isStartTemperatureLocked: boolean;
  isAnisotropyLocked: boolean;
  isTemperatureProfileEnabled: boolean;
  isVtkEnabled: boolean;
  isRawEnabled: boolean;
  isJumpHostEnabled: boolean;
}

interface CmslClusterGeneratorProps {
  user: AuthUser;
}

const DEFAULT_CLUSTER_WORKBENCH_HEIGHT = 960;
const MIN_CLUSTER_WORKBENCH_HEIGHT = 820;
const MAX_LEFT_WORKSPACE_EXPANSION = 184;
const MAX_RIGHT_WORKSPACE_EXPANSION = 540;
const WORKSPACE_WIDTH_KEYBOARD_STEP = 24;
const WORKBENCH_HEIGHT_KEYBOARD_STEP = 48;
const CMSL_CLUSTER_SSH_PROMPT_SESSION_FLAG = 'cmsl-cluster.ssh-prompt';

function clampWorkspaceExpansion(value: number, maximum: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.round(value), 0), maximum);
}

function normalizeClusterWorkbenchHeight(value: number) {
  if (!Number.isFinite(value)) return MIN_CLUSTER_WORKBENCH_HEIGHT;
  return Math.max(MIN_CLUSTER_WORKBENCH_HEIGHT, Math.round(value));
}

function isVisibleFocusTarget(target: HTMLElement | null): target is HTMLElement {
  if (!target?.isConnected) return false;

  let element: HTMLElement | null = target;
  while (element) {
    const style = window.getComputedStyle(element);
    if (element.hidden || style.display === 'none' || style.visibility === 'hidden') return false;
    element = element.parentElement;
  }

  return true;
}

const defaultDraft: ClusterDraft = {
  elements: 'AL, SI',
  siliconWeightPercent: '7.0',
  phases: 'LIQUID:L, FCC_A1, DIAMOND_A4',
  matrixPhase: 'LIQUID:L',
  temperatureMin: '400',
  temperatureMax: '1500',
  temperaturePoint: '900',
  coolingRate: '10.0',
  startTemperature: '1200',
  gridX: '256',
  gridY: '1',
  gridZ: '256',
  gridSpacing: '1.0e-7',
  mpiX: '2',
  mpiY: '1',
  mpiZ: '5',
  boundaryCondition: 'PERIODIC',
  interfaceWidth: '5.0',
  interfaceNoise: '0.0',
  anisotropyFactor: '1.0',
  nfold: '4',
  outputInterval: '1000',
  batchName: 'batch_20260805_071500',
  batchDirectory: './simulations',
  remoteHost: 'dgx-spark',
  remoteUser: 'cmsl',
  isVmAlLocked: true,
  isStartTemperatureLocked: true,
  isAnisotropyLocked: true,
  isTemperatureProfileEnabled: false,
  isVtkEnabled: true,
  isRawEnabled: false,
  isJumpHostEnabled: false,
};

const tabDefinitions: Array<{
  value: ClusterTab;
  labelKey: string;
  Icon: typeof FlaskConical;
}> = [
  { value: 'thermo', labelKey: 'cluster.tabs.thermo', Icon: FlaskConical },
  { value: 'elements', labelKey: 'cluster.tabs.elements', Icon: Atom },
  { value: 'phases', labelKey: 'cluster.tabs.phases', Icon: Boxes },
  { value: 'process', labelKey: 'cluster.tabs.process', Icon: Thermometer },
  { value: 'domain', labelKey: 'cluster.tabs.domain', Icon: Grid3X3 },
  { value: 'phase-field', labelKey: 'cluster.tabs.phaseField', Icon: Waves },
  { value: 'nucleation', labelKey: 'cluster.tabs.nucleation', Icon: CircleDotDashed },
  { value: 'diffusion', labelKey: 'cluster.tabs.diffusion', Icon: Activity },
  { value: 'anisotropy', labelKey: 'cluster.tabs.anisotropy', Icon: Snowflake },
  { value: 'output', labelKey: 'cluster.tabs.output', Icon: FileOutput },
  { value: 'batch', labelKey: 'cluster.tabs.batch', Icon: Package },
  { value: 'visualization', labelKey: 'cluster.tabs.visualization', Icon: BarChart3 },
  { value: 'remote', labelKey: 'cluster.tabs.remote', Icon: Network },
];

function splitCsv(value: string) {
  return value.split(',').map(item => item.trim()).filter(Boolean);
}

function asPositiveInteger(value: string) {
  const numberValue = Number.parseInt(value, 10);
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : 0;
}

/**
 * This is deliberately a display-only draft. The byte-exact Cluster generator
 * has not been supplied to this repository and must be ported from its source
 * before downloaded files or remote submissions are enabled.
 */
function buildPreviewDraft(draft: ClusterDraft, elements: string[], phases: string[]) {
  return [
    '! ========================================================',
    '! CMSL Cluster input draft',
    '! The executable generator contract is not connected.',
    '! ========================================================',
    '',
    '! Elements and composition',
    `NABT=${elements.length}`,
    `ELEMENTS=${draft.elements}`,
    `WF2=${draft.siliconWeightPercent}`,
    '',
    '! Phases',
    `NPHAT=${phases.length}`,
    `PHASES=${draft.phases}`,
    `MATRIX_PHASE=${draft.matrixPhase}`,
    '',
    '! Temperature conditions',
    `TUNDER=${draft.temperatureMin}`,
    `TMAX=${draft.temperatureMax}`,
    `TSTART=${draft.isStartTemperatureLocked ? '! advanced lock active' : draft.startTemperature}`,
    `COOLRATE=${draft.coolingRate}`,
    '',
    '! Domain',
    `IMORI=${draft.gridX}`,
    `JMORI=${draft.gridY}`,
    `KMORI=${draft.gridZ}`,
    `DXL=${draft.gridSpacing}`,
    `NPX=${draft.mpiX}`,
    `NPY=${draft.mpiY}`,
    `NPZ=${draft.mpiZ}`,
    `BCTYPE=${draft.boundaryCondition}`,
    '',
    '! Output',
    `M_BASIC=${draft.outputInterval}`,
    `VTK_OUTPUT=${draft.isVtkEnabled ? 'ON' : 'OFF'}`,
    `RAW_OUTPUT=${draft.isRawEnabled ? 'ON' : 'OFF'}`,
  ];
}

interface FieldProps {
  children: React.ReactNode;
  label: string;
  htmlFor?: string;
  hint?: string;
  className?: string;
}

function Field({ children, label, htmlFor, hint, className }: FieldProps) {
  return (
    <div
      className={`${styles.field}${className ? ` ${className}` : ''}`}
      data-cluster-parameter-row="true"
    >
      <Label htmlFor={htmlFor} className={styles.fieldLabel}>{label}</Label>
      {children}
      {hint ? <p className={styles.fieldHint}>{hint}</p> : null}
    </div>
  );
}

interface SectionCardProps {
  title: string;
  children: React.ReactNode;
  badge?: string;
}

function SectionCard({ title, children, badge }: SectionCardProps) {
  return (
    <section className={styles.sectionCard}>
      <div className={styles.sectionHeader}>
        <h2>{title}</h2>
        {badge ? <span className={styles.sectionBadge}>{badge}</span> : null}
      </div>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}

function PreviewLine({ line }: { line: string }) {
  const trimmed = line.trim();

  if (/^!\s*[=-]+\s*$/.test(trimmed)) {
    return <span className={styles.previewRule}>{line}</span>;
  }

  if (line.startsWith('!')) {
    return <span className={styles.previewComment}>{line}</span>;
  }

  const equalsIndex = line.indexOf('=');
  if (equalsIndex === -1) return <span>{line || ' '}</span>;

  const key = line.slice(0, equalsIndex);
  const value = line.slice(equalsIndex + 1);
  const commentIndex = value.indexOf('!');

  return (
    <span>
      <span className={styles.previewKey}>{key}</span>
      <span className={styles.previewEquals}>=</span>
      <span>{commentIndex === -1 ? value : value.slice(0, commentIndex)}</span>
      {commentIndex !== -1 ? <span className={styles.previewComment}>{value.slice(commentIndex)}</span> : null}
    </span>
  );
}

export function CmslClusterGenerator({ user }: CmslClusterGeneratorProps) {
  const { t } = useLanguage();
  const isLabServerVisible = canAccessLabServerWorkspace(user);
  const generatorShellRef = useRef<HTMLDivElement | null>(null);
  const workspaceResizeDragRef = useRef<ClusterWorkspaceResizeDrag | null>(null);
  const sshConnectionButtonRef = useRef<HTMLButtonElement | null>(null);
  const visualizationTabRef = useRef<HTMLButtonElement | null>(null);
  const sshDialogReturnFocusRef = useRef<HTMLElement | null>(null);
  const hasClaimedInitialSshPromptRef = useRef(false);
  const [draft, setDraft] = useState<ClusterDraft>(defaultDraft);
  const [activeTab, setActiveTab] = useState<ClusterTab>('thermo');
  const [statusMessage, setStatusMessage] = useState(t('cluster.status.integrationPending'));
  const [leftWorkspaceExpansion, setLeftWorkspaceExpansion] = useState(0);
  const [rightWorkspaceExpansion, setRightWorkspaceExpansion] = useState(0);
  const [workbenchHeight, setWorkbenchHeight] = useState<number | null>(null);
  const [renderedWorkbenchHeight, setRenderedWorkbenchHeight] = useState(0);
  const [isSshDialogOpen, setIsSshDialogOpen] = useState(false);
  const [sshSessionIdentity, setSshSessionIdentity] = useState<CmslClusterSshSessionIdentity | null>(null);

  const elements = useMemo(() => splitCsv(draft.elements), [draft.elements]);
  const phases = useMemo(() => splitCsv(draft.phases), [draft.phases]);
  const totalPoints = useMemo(
    () => asPositiveInteger(draft.gridX) * asPositiveInteger(draft.gridY) * asPositiveInteger(draft.gridZ),
    [draft.gridX, draft.gridY, draft.gridZ],
  );
  const totalMpiProcesses = useMemo(
    () => asPositiveInteger(draft.mpiX) * asPositiveInteger(draft.mpiY) * asPositiveInteger(draft.mpiZ),
    [draft.mpiX, draft.mpiY, draft.mpiZ],
  );
  const previewLines = useMemo(
    () => buildPreviewDraft(draft, elements, phases),
    [draft, elements, phases],
  );
  const visibleTabDefinitions = useMemo(
    () => isLabServerVisible
      ? tabDefinitions
      : tabDefinitions.filter(({ value }) => value !== 'remote'),
    [isLabServerVisible],
  );
  const generatorShellStyle: ClusterGeneratorShellStyle | undefined = workbenchHeight === null
    ? undefined
    : { '--cluster-workbench-height': `${workbenchHeight}px` };
  const workspaceStyle: ClusterWorkspaceStyle = {
    '--cluster-workspace-left-expansion': `${leftWorkspaceExpansion}px`,
    '--cluster-workspace-right-expansion': `${rightWorkspaceExpansion}px`,
  };
  const currentWorkbenchHeight = workbenchHeight
    ?? (renderedWorkbenchHeight || DEFAULT_CLUSTER_WORKBENCH_HEIGHT);

  useEffect(() => {
    if (hasClaimedInitialSshPromptRef.current) return;
    hasClaimedInitialSshPromptRef.current = true;

    if (claimAuthSessionFlag(CMSL_CLUSTER_SSH_PROMPT_SESSION_FLAG)) {
      setIsSshDialogOpen(true);
    }
  }, []);

  useEffect(() => {
    const shell = generatorShellRef.current;
    if (!shell) return undefined;

    const reportHeight = () => {
      const height = Math.round(shell.getBoundingClientRect().height);
      if (height > 0) {
        setRenderedWorkbenchHeight(currentHeight => currentHeight === height ? currentHeight : height);
      }
    };

    reportHeight();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reportHeight);
      return () => window.removeEventListener('resize', reportHeight);
    }

    const observer = new ResizeObserver(reportHeight);
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);

  const getCurrentWorkbenchHeight = () => {
    const renderedHeight = generatorShellRef.current?.getBoundingClientRect().height ?? 0;
    if (renderedHeight > 0) return renderedHeight;
    return workbenchHeight ?? (renderedWorkbenchHeight || DEFAULT_CLUSTER_WORKBENCH_HEIGHT);
  };

  const getWorkspaceExpansion = (edge: ClusterWorkspaceResizeEdge) => {
    if (edge === 'left') return leftWorkspaceExpansion;
    if (edge === 'right') return rightWorkspaceExpansion;
    return getCurrentWorkbenchHeight();
  };

  const setWorkspaceResizeValue = (edge: ClusterWorkspaceResizeEdge, value: number) => {
    if (edge === 'left') {
      setLeftWorkspaceExpansion(clampWorkspaceExpansion(value, MAX_LEFT_WORKSPACE_EXPANSION));
      return;
    }
    if (edge === 'right') {
      setRightWorkspaceExpansion(clampWorkspaceExpansion(value, MAX_RIGHT_WORKSPACE_EXPANSION));
      return;
    }
    setWorkbenchHeight(normalizeClusterWorkbenchHeight(value));
  };

  const handleWorkspaceResizePointerDown = (
    edge: ClusterWorkspaceResizeEdge,
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    workspaceResizeDragRef.current = {
      edge,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startValue: getWorkspaceExpansion(edge),
    };
  };

  const handleWorkspaceResizePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const dragState = workspaceResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    if (dragState.edge === 'left') {
      setWorkspaceResizeValue('left', dragState.startValue + dragState.startX - event.clientX);
      return;
    }
    if (dragState.edge === 'right') {
      setWorkspaceResizeValue('right', dragState.startValue + event.clientX - dragState.startX);
      return;
    }
    setWorkspaceResizeValue('height', dragState.startValue + event.clientY - dragState.startY);
  };

  const handleWorkspaceResizePointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const dragState = workspaceResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    workspaceResizeDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleWorkspaceResizeKeyDown = (
    edge: ClusterWorkspaceResizeEdge,
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    const currentValue = getWorkspaceExpansion(edge);
    if (edge === 'height') {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setWorkspaceResizeValue(edge, currentValue - WORKBENCH_HEIGHT_KEYBOARD_STEP);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setWorkspaceResizeValue(edge, currentValue + WORKBENCH_HEIGHT_KEYBOARD_STEP);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setWorkspaceResizeValue(edge, MIN_CLUSTER_WORKBENCH_HEIGHT);
      }
      return;
    }

    const increaseKey = edge === 'left' ? 'ArrowLeft' : 'ArrowRight';
    const decreaseKey = edge === 'left' ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === increaseKey) {
      event.preventDefault();
      setWorkspaceResizeValue(edge, currentValue + WORKSPACE_WIDTH_KEYBOARD_STEP);
    } else if (event.key === decreaseKey) {
      event.preventDefault();
      setWorkspaceResizeValue(edge, currentValue - WORKSPACE_WIDTH_KEYBOARD_STEP);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setWorkspaceResizeValue(edge, 0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setWorkspaceResizeValue(
        edge,
        edge === 'left' ? MAX_LEFT_WORKSPACE_EXPANSION : MAX_RIGHT_WORKSPACE_EXPANSION,
      );
    }
  };

  const updateDraft = <Key extends keyof ClusterDraft>(key: Key, value: ClusterDraft[Key]) => {
    setDraft(currentDraft => ({ ...currentDraft, [key]: value }));
  };

  const reportIntegrationPending = (action: string) => {
    setStatusMessage(`${action}: ${t('cluster.status.integrationPending')}`);
  };

  const validateDraft = () => {
    if (elements.length === 0 || phases.length === 0 || totalPoints === 0) {
      setStatusMessage(t('cluster.status.completeRequiredFields'));
      return;
    }

    setStatusMessage(t('cluster.status.validationNeedsGenerator'));
  };

  const copyPreview = async () => {
    if (!navigator.clipboard) {
      setStatusMessage(t('cluster.status.copyUnavailable'));
      return;
    }

    await navigator.clipboard.writeText(previewLines.join('\n'));
    setStatusMessage(t('cluster.status.previewCopied'));
  };

  const handleTabChange = (value: string) => {
    const nextTab = value as ClusterTab;
    setActiveTab(nextTab);

    if (nextTab === 'visualization' && !sshSessionIdentity) {
      sshDialogReturnFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      setIsSshDialogOpen(true);
    }
  };

  const requestSshDialog = () => {
    sshDialogReturnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setIsSshDialogOpen(true);
  };

  const getSshDialogReturnFocusTarget = () => {
    const requestedTarget = sshDialogReturnFocusRef.current;
    if (isVisibleFocusTarget(requestedTarget)) return requestedTarget;
    if (isVisibleFocusTarget(sshConnectionButtonRef.current)) return sshConnectionButtonRef.current;
    return isVisibleFocusTarget(visualizationTabRef.current) ? visualizationTabRef.current : null;
  };

  const renderTab = (tab: ClusterTab) => {
    switch (tab) {
      case 'thermo':
        return (
          <>
            <SectionCard title={t('cluster.sections.thermodynamicDatabase')}>
              <div className={styles.fieldGrid}>
                <Field label={t('cluster.fields.thermodynamicDatabase')} htmlFor="cluster-tdb">
                  <Input id="cluster-tdb" className={styles.input} value={t('cluster.status.noFile')} disabled />
                </Field>
                <div className={styles.inlineActions}>
                  <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.loadTdb'))}>
                    <Database />{t('cluster.actions.loadTdb')}
                  </Button>
                  <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.clearTdb'))}>
                    {t('cluster.actions.clearTdb')}
                  </Button>
                </div>
              </div>
              <div className={styles.callout}>
                <Info aria-hidden="true" />
                <span>{t('cluster.messages.thermoUnavailable')}</span>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.equilibriumCalculation')}>
              <div className={styles.fieldGrid}>
                <Field label="Elements" htmlFor="cluster-thermo-elements">
                  <Input id="cluster-thermo-elements" className={styles.input} value={draft.elements} onChange={event => updateDraft('elements', event.target.value)} />
                </Field>
                <Field label="Temperature min" htmlFor="cluster-temperature-min">
                  <Input id="cluster-temperature-min" className={styles.input} value={draft.temperatureMin} onChange={event => updateDraft('temperatureMin', event.target.value)} inputMode="decimal" />
                </Field>
                <Field label="Temperature max" htmlFor="cluster-temperature-max">
                  <Input id="cluster-temperature-max" className={styles.input} value={draft.temperatureMax} onChange={event => updateDraft('temperatureMax', event.target.value)} inputMode="decimal" />
                </Field>
                <Field label="Point temperature" htmlFor="cluster-temperature-point">
                  <Input id="cluster-temperature-point" className={styles.input} value={draft.temperaturePoint} onChange={event => updateDraft('temperaturePoint', event.target.value)} inputMode="decimal" />
                </Field>
              </div>
              <div className={styles.inlineActions}>
                <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => setActiveTab('elements')}>
                  {t('cluster.actions.applyToElements')}
                </Button>
                <Button type="button" size="sm" className={styles.primaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.calculatePoint'))}>
                  {t('cluster.actions.calculatePoint')}
                </Button>
              </div>
            </SectionCard>
          </>
        );
      case 'elements':
        return (
          <>
            <SectionCard title={t('cluster.sections.elements')}>
              <div className={styles.fieldGrid}>
                <Field label="nABT" htmlFor="cluster-nabt">
                  <Input id="cluster-nabt" className={styles.input} value={String(elements.length)} readOnly />
                </Field>
                <Field label="Elements CSV" htmlFor="cluster-elements" hint="e.g. AL, SI, MG">
                  <Input id="cluster-elements" className={styles.input} value={draft.elements} onChange={event => updateDraft('elements', event.target.value)} />
                </Field>
              </div>
              <div className={styles.callout}>
                <Info aria-hidden="true" />
                <span>{elements[0] ? `${t('cluster.messages.solvent')}: ${elements[0]} (${t('cluster.messages.balance')})` : t('cluster.messages.addElement')}</span>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.initialComposition')}>
              <div className={styles.fieldGrid}>
                {elements.slice(1).map((element, index) => (
                  <Field key={element} label={`${element.toUpperCase()} (wt %)`} htmlFor={`cluster-composition-${element}`}>
                    <Input
                      id={`cluster-composition-${element}`}
                      className={styles.input}
                      value={index === 0 ? draft.siliconWeightPercent : '0.0'}
                      onChange={event => index === 0 && updateDraft('siliconWeightPercent', event.target.value)}
                      disabled={index !== 0}
                      inputMode="decimal"
                    />
                  </Field>
                ))}
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.matrixMolarVolume')}>
              <label className={styles.checkboxChip} htmlFor="cluster-vm-al-lock">
                <Checkbox id="cluster-vm-al-lock" checked={draft.isVmAlLocked} onCheckedChange={checked => updateDraft('isVmAlLocked', checked === true)} />
                {t('cluster.actions.advancedLock')}
              </label>
              <Field label="VM_Al (m³/mol)" htmlFor="cluster-vm-al">
                <Input id="cluster-vm-al" className={styles.input} defaultValue="1.0e-5" disabled={draft.isVmAlLocked} />
              </Field>
            </SectionCard>
          </>
        );
      case 'phases':
        return (
          <>
            <SectionCard title={t('cluster.sections.phases')}>
              <div className={styles.fieldGrid}>
                <Field label="nPHAT" htmlFor="cluster-nphat">
                  <Input id="cluster-nphat" className={styles.input} value={String(phases.length)} readOnly />
                </Field>
                <Field label="Phases" htmlFor="cluster-phases">
                  <Textarea id="cluster-phases" className={styles.textarea} value={draft.phases} onChange={event => updateDraft('phases', event.target.value)} />
                </Field>
                <Field label="Matrix phase">
                  <Select value={draft.matrixPhase} onValueChange={value => updateDraft('matrixPhase', value)}>
                    <SelectTrigger className={styles.selectTrigger}><SelectValue /></SelectTrigger>
                    <SelectContent>{phases.map(phase => <SelectItem key={phase} value={phase}>{phase}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.phaseConfiguration')}>
              <div className={styles.listBox}>
                {phases.map((phase, index) => (
                  <div key={phase} className={styles.listRow}>
                    <span>PH{index + 1}: {phase}</span>
                    <span>{t('cluster.messages.defaultGrainsCycles')}</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          </>
        );
      case 'process':
        return (
          <>
            <SectionCard title={t('cluster.sections.temperatureConditions')}>
              <div className={styles.fieldGrid}>
                <Field label="TUNDER" htmlFor="cluster-process-tunder"><Input id="cluster-process-tunder" className={styles.input} value={draft.temperatureMin} onChange={event => updateDraft('temperatureMin', event.target.value)} /></Field>
                <Field label="COOLRATE" htmlFor="cluster-cooling-rate"><Input id="cluster-cooling-rate" className={styles.input} value={draft.coolingRate} onChange={event => updateDraft('coolingRate', event.target.value)} /></Field>
              </div>
              <label className={styles.checkboxChip} htmlFor="cluster-temperature-profile">
                <Checkbox id="cluster-temperature-profile" checked={draft.isTemperatureProfileEnabled} onCheckedChange={checked => updateDraft('isTemperatureProfileEnabled', checked === true)} />
                {t('cluster.actions.useTemperatureProfile')}
              </label>
            </SectionCard>
            <SectionCard title={t('cluster.sections.simulationStartTemperature')}>
              <label className={styles.checkboxChip} htmlFor="cluster-tstart-lock">
                <Checkbox id="cluster-tstart-lock" checked={draft.isStartTemperatureLocked} onCheckedChange={checked => updateDraft('isStartTemperatureLocked', checked === true)} />
                {t('cluster.actions.advancedLock')}
              </label>
              <Field label="TSTART" htmlFor="cluster-tstart"><Input id="cluster-tstart" className={styles.input} value={draft.startTemperature} onChange={event => updateDraft('startTemperature', event.target.value)} disabled={draft.isStartTemperatureLocked} /></Field>
            </SectionCard>
          </>
        );
      case 'domain':
        return (
          <>
            <SectionCard title={t('cluster.sections.gridDimensions')}>
              <div className={styles.fieldGrid}>
                <Field label="IMORI" htmlFor="cluster-grid-x"><Input id="cluster-grid-x" className={styles.input} value={draft.gridX} onChange={event => updateDraft('gridX', event.target.value)} inputMode="numeric" /></Field>
                <Field label="JMORI" htmlFor="cluster-grid-y"><Input id="cluster-grid-y" className={styles.input} value={draft.gridY} onChange={event => updateDraft('gridY', event.target.value)} inputMode="numeric" /></Field>
                <Field label="KMORI" htmlFor="cluster-grid-z"><Input id="cluster-grid-z" className={styles.input} value={draft.gridZ} onChange={event => updateDraft('gridZ', event.target.value)} inputMode="numeric" /></Field>
                <Field label="DXL" htmlFor="cluster-grid-spacing"><Input id="cluster-grid-spacing" className={styles.input} value={draft.gridSpacing} onChange={event => updateDraft('gridSpacing', event.target.value)} /></Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.mpiPartitioning')}>
              <div className={styles.fieldGrid}>
                <Field label="NPX" htmlFor="cluster-mpi-x"><Input id="cluster-mpi-x" className={styles.input} value={draft.mpiX} onChange={event => updateDraft('mpiX', event.target.value)} inputMode="numeric" /></Field>
                <Field label="NPY" htmlFor="cluster-mpi-y"><Input id="cluster-mpi-y" className={styles.input} value={draft.mpiY} onChange={event => updateDraft('mpiY', event.target.value)} inputMode="numeric" /></Field>
                <Field label="NPZ" htmlFor="cluster-mpi-z"><Input id="cluster-mpi-z" className={styles.input} value={draft.mpiZ} onChange={event => updateDraft('mpiZ', event.target.value)} inputMode="numeric" /></Field>
              </div>
              <p className={styles.derivedValue}>{t('cluster.messages.totalMpiProcesses')}: {totalMpiProcesses}</p>
            </SectionCard>
            <SectionCard title={t('cluster.sections.boundaryConditions')}>
              <Field label="BCTYPE">
                <Select value={draft.boundaryCondition} onValueChange={value => updateDraft('boundaryCondition', value)}>
                  <SelectTrigger className={styles.selectTrigger}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERIODIC">PERIODIC</SelectItem>
                    <SelectItem value="NEUMANN">NEUMANN</SelectItem>
                    <SelectItem value="DIRICHLET">DIRICHLET</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </SectionCard>
          </>
        );
      case 'phase-field':
        return (
          <>
            <SectionCard title={t('cluster.sections.interfaceParameters')}>
              <div className={styles.fieldGrid}>
                <Field label="WIDTHINT" htmlFor="cluster-interface-width"><Input id="cluster-interface-width" className={styles.input} value={draft.interfaceWidth} onChange={event => updateDraft('interfaceWidth', event.target.value)} /></Field>
                <Field label="CNOISE1" htmlFor="cluster-interface-noise"><Input id="cluster-interface-noise" className={styles.input} value={draft.interfaceNoise} onChange={event => updateDraft('interfaceNoise', event.target.value)} /></Field>
                <Field label="TIFACTOR" htmlFor="cluster-interface-factor"><Input id="cluster-interface-factor" className={styles.input} value={draft.anisotropyFactor} onChange={event => updateDraft('anisotropyFactor', event.target.value)} /></Field>
              </div>
              <label className={styles.checkboxChip} htmlFor="cluster-aaa2-lock">
                <Checkbox id="cluster-aaa2-lock" checked={draft.isAnisotropyLocked} onCheckedChange={checked => updateDraft('isAnisotropyLocked', checked === true)} />
                {t('cluster.actions.advancedLock')}
              </label>
            </SectionCard>
            <SectionCard title={t('cluster.sections.interfaceEnergy')}>
              <div className={styles.fieldGrid}>
                <Field label="SIGMASL" htmlFor="cluster-sigmasl"><Input id="cluster-sigmasl" className={styles.input} defaultValue="0.2" /></Field>
                <Field label="SIGMASS" htmlFor="cluster-sigmass"><Input id="cluster-sigmass" className={styles.input} defaultValue="0.1" /></Field>
              </div>
            </SectionCard>
          </>
        );
      case 'nucleation':
        return (
          <>
            <SectionCard title={t('cluster.sections.nucleusParameters')}>
              <div className={styles.fieldGrid}>
                <Field label="IRAD" htmlFor="cluster-irad"><Input id="cluster-irad" className={styles.input} defaultValue="3" inputMode="numeric" /></Field>
                <Field label="NPERIOD" htmlFor="cluster-nperiod"><Input id="cluster-nperiod" className={styles.input} defaultValue="100" inputMode="numeric" /></Field>
                <Field label="CRITDF" htmlFor="cluster-critdf"><Input id="cluster-critdf" className={styles.input} defaultValue="0.02" /></Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.heterogeneousNucleation')}>
              <div className={styles.callout}>
                <Info aria-hidden="true" />
                <span>{t('cluster.messages.nucleationConfiguration')}</span>
              </div>
            </SectionCard>
          </>
        );
      case 'diffusion':
        return (
          <>
            <SectionCard title={t('cluster.sections.diffusion')}>
              <div className={styles.fieldGrid}>
                <Field label="IDIAG" htmlFor="cluster-idiag"><Input id="cluster-idiag" className={styles.input} defaultValue="0" inputMode="numeric" /></Field>
                <Field label={t('cluster.fields.diffusivityFile')} htmlFor="cluster-diffusivity-file"><Input id="cluster-diffusivity-file" className={styles.input} placeholder={t('cluster.fields.optional')} /></Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.diffusionSlowdown')}>
              <div className={styles.callout}>
                <Info aria-hidden="true" />
                <span>{t('cluster.messages.diffusionConfiguration')}</span>
              </div>
            </SectionCard>
          </>
        );
      case 'anisotropy':
        return (
          <>
            <SectionCard title={t('cluster.sections.crystalSymmetry')} badge={t('cluster.badges.required')}>
              <div className={styles.fieldGrid}>
                {phases.map((phase, index) => (
                  <Field key={phase} label={`NFOLD_PH${index + 1}: ${phase}`}>
                    <Select value={draft.nfold} onValueChange={value => updateDraft('nfold', value)}>
                      <SelectTrigger className={styles.selectTrigger}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">0 (isotropic)</SelectItem>
                        <SelectItem value="2">2 (2-fold)</SelectItem>
                        <SelectItem value="4">4 (cubic)</SelectItem>
                        <SelectItem value="6">6 (hexagonal)</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                ))}
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.anisotropyStrength')}>
              <div className={styles.fieldGrid}>
                <Field label="EPS4" htmlFor="cluster-eps4"><Input id="cluster-eps4" className={styles.input} defaultValue="0.03" /></Field>
                <Field label="BMMMU4" htmlFor="cluster-bmmmu4"><Input id="cluster-bmmmu4" className={styles.input} defaultValue="1.0" /></Field>
              </div>
            </SectionCard>
          </>
        );
      case 'output':
        return (
          <>
            <SectionCard title={t('cluster.sections.outputIntervals')}>
              <div className={styles.fieldGrid}>
                <Field label="M_BASIC" htmlFor="cluster-output-interval"><Input id="cluster-output-interval" className={styles.input} value={draft.outputInterval} onChange={event => updateDraft('outputInterval', event.target.value)} inputMode="numeric" /></Field>
                <Field label="M_GRAPHIC" htmlFor="cluster-graphic-interval"><Input id="cluster-graphic-interval" className={styles.input} defaultValue="1000" inputMode="numeric" /></Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.outputFormats')}>
              <div className={styles.checkboxRow}>
                <label className={styles.checkboxChip} htmlFor="cluster-vtk-output"><Checkbox id="cluster-vtk-output" checked={draft.isVtkEnabled} onCheckedChange={checked => updateDraft('isVtkEnabled', checked === true)} />VTK</label>
                <label className={styles.checkboxChip} htmlFor="cluster-raw-output"><Checkbox id="cluster-raw-output" checked={draft.isRawEnabled} onCheckedChange={checked => updateDraft('isRawEnabled', checked === true)} />RAW</label>
              </div>
            </SectionCard>
          </>
        );
      case 'batch':
        return (
          <>
            <SectionCard title={t('cluster.sections.batchGeneration')}>
              <p className={styles.sectionDescription}>{t('cluster.messages.batchDescription')}</p>
              <div className={styles.fieldGrid}>
                <Field label={t('cluster.fields.baseDirectory')} htmlFor="cluster-batch-directory"><Input id="cluster-batch-directory" className={styles.input} value={draft.batchDirectory} onChange={event => updateDraft('batchDirectory', event.target.value)} /></Field>
                <Field label={t('cluster.fields.batchName')} htmlFor="cluster-batch-name"><Input id="cluster-batch-name" className={styles.input} value={draft.batchName} onChange={event => updateDraft('batchName', event.target.value)} /></Field>
                <Field label={t('cluster.fields.mpiProcesses')} htmlFor="cluster-batch-mpi"><Input id="cluster-batch-mpi" className={styles.input} value={String(totalMpiProcesses)} readOnly /></Field>
              </div>
            </SectionCard>
            <SectionCard title={t('cluster.sections.parameterVariations')}>
              <div className={styles.listBox}><div className={styles.emptyList}>{t('cluster.messages.noVariations')}</div></div>
              <div className={styles.inlineActions}><Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.addVariation'))}>{t('cluster.actions.addVariation')}</Button><Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.generateBatch'))}>{t('cluster.actions.generateBatch')}</Button></div>
            </SectionCard>
          </>
        );
      case 'visualization':
        return (
          <CmslClusterVisualizationMock
            isConnected={Boolean(sshSessionIdentity)}
            sshUsername={sshSessionIdentity?.sshUsername ?? null}
            onRequestConnection={requestSshDialog}
          />
        );
      case 'remote':
        return (
          <>
            <SectionCard title={t('cluster.sections.remoteConnection')}>
              <p className={styles.sectionDescription}>{t('cluster.messages.remoteDescription')}</p>
              <label className={styles.checkboxChip} htmlFor="cluster-jump-host"><Checkbox id="cluster-jump-host" checked={draft.isJumpHostEnabled} onCheckedChange={checked => updateDraft('isJumpHostEnabled', checked === true)} />{t('cluster.actions.useJumpHost')}</label>
            </SectionCard>
            <SectionCard title={t('cluster.sections.targetHost')}>
              <div className={styles.fieldGrid}>
                <Field label={t('cluster.fields.host')} htmlFor="cluster-remote-host"><Input id="cluster-remote-host" className={styles.input} value={draft.remoteHost} onChange={event => updateDraft('remoteHost', event.target.value)} /></Field>
                <Field label={t('cluster.fields.user')} htmlFor="cluster-remote-user"><Input id="cluster-remote-user" className={styles.input} value={draft.remoteUser} onChange={event => updateDraft('remoteUser', event.target.value)} /></Field>
                <Field label={t('cluster.fields.port')} htmlFor="cluster-remote-port"><Input id="cluster-remote-port" className={styles.input} defaultValue="22" inputMode="numeric" /></Field>
              </div>
              <div className={styles.inlineActions}><Button type="button" size="sm" className={styles.primaryButton} onClick={() => reportIntegrationPending(t('cluster.actions.connect'))}><Cloud />{t('cluster.actions.connect')}</Button></div>
            </SectionCard>
          </>
        );
    }
  };

  return (
    <main className={styles.generatorPage}>
      <div
        ref={generatorShellRef}
        className={styles.generatorShell}
        style={generatorShellStyle}
        data-cluster-generator-shell="true"
      >
        <header className={styles.generatorHeader}>
          <div className={styles.generatorTitleGroup}>
            <h1>{t('cluster.generator.title')}</h1>
            <span className={styles.productBadge}>{t('cluster.generator.badge')}</span>
          </div>
          <div className={styles.generatorHeaderActions}>
            <span className={styles.statusPill}><span aria-hidden="true" />{t('cluster.status.tdb')}: {t('cluster.status.noFile')}</span>
            <span
              className={`${styles.statusPill} ${sshSessionIdentity ? styles.sshStatusConnected : ''}`}
              aria-live="polite"
            >
              <span aria-hidden="true" />SSH: {sshSessionIdentity ? t('cluster.lab.connected') : t('cluster.lab.disconnected')}
            </span>
            <Button
              ref={sshConnectionButtonRef}
              type="button"
              variant="outline"
              size="sm"
              className={styles.headerButton}
              onClick={requestSshDialog}
            >
              {sshSessionIdentity ? t('cluster.sshDialog.reconnect') : t('cluster.visualization.connectAction')}
            </Button>
            {isLabServerVisible ? (
              <>
                <span className={styles.statusPill}><span aria-hidden="true" />{t('cluster.status.remote')}: {t('cluster.status.disconnected')}</span>
                <Button asChild type="button" variant="outline" size="sm" className={styles.headerButton}>
                  <Link href="/cmsl-cluster/lab">{t('cluster.lab.openWorkspace')}</Link>
                </Button>
              </>
            ) : null}
            <Button type="button" variant="outline" size="sm" className={`${styles.headerButton} ${styles.logoutButton}`} onClick={() => reportIntegrationPending(t('cluster.actions.logout'))}>{t('cluster.actions.logout')}</Button>
          </div>
        </header>

        <div className={styles.menuBar}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className={styles.menuTrigger}>{t('cluster.menu.file')}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={styles.menuContent}>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.newFromTemplate'))}>{t('cluster.actions.newFromTemplate')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.openInputFile'))}>{t('cluster.actions.openInputFile')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.saveDownload'))}>{t('cluster.actions.saveDownload')}</DropdownMenuItem>
              {isLabServerVisible ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link href="/cmsl-cluster/lab">{t('cluster.lab.openWorkspace')}</Link></DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className={styles.menuTrigger}>{t('cluster.menu.templates')}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={styles.menuContent}>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.saveTemplate'))}>{t('cluster.actions.saveTemplate')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.manageTemplates'))}>{t('cluster.actions.manageTemplates')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className={styles.menuTrigger}>{t('cluster.menu.tools')}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={styles.menuContent}>
              <DropdownMenuItem onSelect={validateDraft}>{t('cluster.actions.validate')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.estimateCost'))}>{t('cluster.actions.estimateCost')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className={styles.menuTrigger}>{t('cluster.menu.help')}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={styles.menuContent}>
              <DropdownMenuItem onSelect={() => reportIntegrationPending(t('cluster.actions.about'))}>{t('cluster.actions.about')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className={styles.workbenchBody} data-active-tab={activeTab}>
          <section className={styles.editorPanel} aria-label={t('cluster.generator.editor')}>
            <Tabs value={activeTab} onValueChange={handleTabChange} orientation="vertical" className={styles.tabsRoot}>
              <aside className={styles.tabsSidebar} aria-label={t('cluster.generator.editorTabs')}>
                <p className={styles.tabsSidebarTitle}>{t('cluster.generator.editorTabs')}</p>
                <TabsList className={styles.tabsList} aria-label={t('cluster.generator.editorTabs')}>
                  {visibleTabDefinitions.map(({ value, labelKey, Icon }) => (
                    <TabsTrigger
                      key={value}
                      ref={value === 'visualization' ? visualizationTabRef : undefined}
                      value={value}
                      className={styles.tabTrigger}
                    >
                      <Icon aria-hidden="true" />
                      <span>{t(labelKey)}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </aside>
              <div
                className={styles.resizableWorkspace}
                style={workspaceStyle}
                data-expanded={leftWorkspaceExpansion > 0 || rightWorkspaceExpansion > 0 ? 'true' : 'false'}
                data-cluster-editor-workspace="true"
              >
                <div className={styles.tabWorkspace}>
                  {visibleTabDefinitions.map(({ value }) => (
                    <TabsContent key={value} value={value} className={styles.tabContent}>
                      <div className={styles.tabScrollArea}>{renderTab(value)}</div>
                    </TabsContent>
                  ))}
                </div>
                <div className={styles.actionBar}>
                  <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => setStatusMessage(t('cluster.status.previewUpdated'))}>{t('cluster.actions.updatePreview')}</Button>
                  <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={validateDraft}>{t('cluster.actions.validate')}</Button>
                  <Button type="button" variant="outline" size="sm" className={styles.secondaryButton} onClick={() => { setDraft(defaultDraft); setStatusMessage(t('cluster.status.templateRestored')); }}>{t('cluster.actions.resetTemplate')}</Button>
                  <Button type="button" size="sm" className={`${styles.primaryButton} ${styles.saveButton}`} onClick={() => reportIntegrationPending(t('cluster.actions.saveToFile'))}><Save />{t('cluster.actions.saveToFile')}</Button>
                </div>
                <button
                  type="button"
                  className={`${styles.workspaceResizeHandle} ${styles.workspaceResizeHandleLeft}`}
                  title={t('cluster.generator.resizeLeft')}
                  aria-label={t('cluster.generator.resizeLeft')}
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={MAX_LEFT_WORKSPACE_EXPANSION}
                  aria-valuenow={leftWorkspaceExpansion}
                  aria-valuetext={`${leftWorkspaceExpansion}px`}
                  onPointerDown={event => handleWorkspaceResizePointerDown('left', event)}
                  onPointerMove={handleWorkspaceResizePointerMove}
                  onPointerUp={handleWorkspaceResizePointerEnd}
                  onPointerCancel={handleWorkspaceResizePointerEnd}
                  onLostPointerCapture={handleWorkspaceResizePointerEnd}
                  onKeyDown={event => handleWorkspaceResizeKeyDown('left', event)}
                >
                  <GripVertical aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceResizeHandle} ${styles.workspaceResizeHandleRight}`}
                  title={t('cluster.generator.resizeRight')}
                  aria-label={t('cluster.generator.resizeRight')}
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={MAX_RIGHT_WORKSPACE_EXPANSION}
                  aria-valuenow={rightWorkspaceExpansion}
                  aria-valuetext={`${rightWorkspaceExpansion}px`}
                  onPointerDown={event => handleWorkspaceResizePointerDown('right', event)}
                  onPointerMove={handleWorkspaceResizePointerMove}
                  onPointerUp={handleWorkspaceResizePointerEnd}
                  onPointerCancel={handleWorkspaceResizePointerEnd}
                  onLostPointerCapture={handleWorkspaceResizePointerEnd}
                  onKeyDown={event => handleWorkspaceResizeKeyDown('right', event)}
                >
                  <GripVertical aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceResizeHandle} ${styles.workspaceResizeHandleBottom}`}
                  title={t('cluster.generator.resizeHeight')}
                  aria-label={t('cluster.generator.resizeHeight')}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-valuemin={MIN_CLUSTER_WORKBENCH_HEIGHT}
                  aria-valuemax={Number.MAX_SAFE_INTEGER}
                  aria-valuenow={currentWorkbenchHeight}
                  aria-valuetext={`${currentWorkbenchHeight}px`}
                  onPointerDown={event => handleWorkspaceResizePointerDown('height', event)}
                  onPointerMove={handleWorkspaceResizePointerMove}
                  onPointerUp={handleWorkspaceResizePointerEnd}
                  onPointerCancel={handleWorkspaceResizePointerEnd}
                  onLostPointerCapture={handleWorkspaceResizePointerEnd}
                  onKeyDown={event => handleWorkspaceResizeKeyDown('height', event)}
                >
                  <GripHorizontal aria-hidden="true" />
                </button>
              </div>
            </Tabs>
          </section>

          {activeTab !== 'visualization' ? <aside className={styles.previewPanel} aria-label={t('cluster.generator.preview')}>
            <div className={styles.previewHeader}>
              <div>
                <h2>{t('cluster.generator.preview')}</h2>
                <p>AA_PFM_input.TXT</p>
              </div>
              <div className={styles.previewActions}>
                <Button type="button" variant="ghost" size="sm" className={styles.previewButton} onClick={() => reportIntegrationPending(t('cluster.actions.openInputFile'))}><FolderOpen />{t('cluster.actions.open')}</Button>
                <Button type="button" variant="ghost" size="sm" className={styles.previewButton} onClick={() => reportIntegrationPending(t('cluster.actions.saveTemplate'))}><FileText />{t('cluster.actions.save')}</Button>
                <Button type="button" variant="ghost" size="sm" className={styles.previewButton} onClick={() => void copyPreview()}><Copy />{t('cluster.actions.copy')}</Button>
              </div>
            </div>
            <pre className={styles.previewBody} aria-live="polite">{previewLines.map((line, index) => <PreviewLine key={`${line}-${index}`} line={line} />)}</pre>
          </aside> : null}
        </div>

        <footer className={styles.statusBar}>
          <span className={styles.statusMessage}><span aria-hidden="true" />{statusMessage}</span>
          <span className={styles.dimensionSummary}>{draft.gridX} × {draft.gridY} × {draft.gridZ} = {totalPoints.toLocaleString()} pts · {draft.boundaryCondition}</span>
        </footer>
      </div>
      <CmslClusterSshSessionDialog
        defaultEmail={user.email ?? ''}
        open={isSshDialogOpen}
        onOpenChange={setIsSshDialogOpen}
        onConnected={setSshSessionIdentity}
        getReturnFocusTarget={getSshDialogReturnFocusTarget}
      />
    </main>
  );
}
