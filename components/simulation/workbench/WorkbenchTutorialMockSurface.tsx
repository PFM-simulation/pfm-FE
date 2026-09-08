'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Check,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ServerCog,
  Settings,
  SkipBack,
  SkipForward,
} from 'lucide-react';

import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { ParameterSectionTabs } from '@/components/pages/simulation/simulation2/ParameterSectionTabs';
import type { ChatMessage } from '@/components/pages/simulation/simulation2/workflowTypes';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { Slider } from '@/components/ui/slider';
import { RunProgressSection } from '@/components/simulation/workbench/RunProgressSection';
import { ContextInformationDisclosure } from '@/components/simulation/workbench/ContextInformationDisclosure';
import { ContextPanel } from '@/components/simulation/workbench/ContextPanel';
import { JobLogConsolePanel } from '@/components/simulation/workbench/JobLogConsolePanel';
import { ParametersWorkbenchView } from '@/components/simulation/workbench/ParametersWorkbenchView';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout';
import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import { WorkbenchSecondaryActions } from '@/components/simulation/workbench/WorkbenchSecondaryActions';
import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import type { WorkbenchTab } from '@/components/simulation/workbench/types';
import { VtkViewerToolbar } from '@/components/simulation/viewer/VtkViewerToolbar';
import {
  VtkOptimizationSettingsPanel,
  type VtkOptimizationSettings,
} from '@/components/simulation/viewer/VtkOptimizationSettingsPanel';

import contextSectionStyles from './ContextPanelSection.module.css';
import parameterStyles from '@/components/pages/simulation/simulation2/ParameterPanel.module.css';
import styles from './WorkbenchTutorialDialog.module.css';

interface WorkbenchTutorialMockSurfaceProps {
  activeTab: WorkbenchTab;
  chatInput: string;
  chatMessages: ChatMessage[];
  gradientEnabled: boolean;
  visualizationOpen: boolean;
  timelineMoved: boolean;
  analysisComplete: boolean;
  onWorkspaceTrigger: (trigger: 'navigation' | 'drawer') => void;
  onSessionSelect: () => void;
  onChatInputChange: (value: string) => void;
  onChatSend: () => void;
  onTabChange: (tab: WorkbenchTab) => void;
  onGradientChange: () => void;
  onRun: () => void;
  onTimelineMove: () => void;
  onAnalysis: () => void;
}

const PARAMETER_SECTIONS = [
  { id: 'input-setup', label: '입력 설정' },
  { id: 'process-conditions', label: '공정 조건' },
  { id: 'domain-grid', label: '도메인 및 격자' },
  { id: 'output-configuration', label: '출력 설정' },
];

function TutorialWorkspaceSidebar({ onSessionSelect }: { onSessionSelect: () => void }) {
  const { language, t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 pb-4 pt-1">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 pl-10">
            <h2 className="truncate text-base font-semibold tracking-tight">{t('simulation2.sidebar.workspace')}</h2>
          </div>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)]">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="mb-3 flex min-h-10 items-center justify-between rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 text-xs text-[var(--pfm-text-muted,#64748b)]">
          <span>{t('simulation2.sidebar.sessionsLabel')} 1/1 · 2{language === 'ko' ? t('simulation2.sidebar.sessionsUnit') : ` ${t('simulation2.sidebar.sessionsUnit')}`}</span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pfm-text-muted,#64748b)]" />
          <Input
            readOnly
            placeholder={t('simulation2.sidebar.search')}
            className="h-10 rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] pl-9 text-[0.8125rem]"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0">
              <ChevronRight className="h-3.5 w-3.5 rotate-90" aria-hidden="true" />
            </Button>
            <button
              type="button"
              data-tutorial-target="session"
              className="relative isolate flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-2 text-left text-[0.8125rem] text-[var(--pfm-primary,#1d4ed8)] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:content-['']"
              onClick={onSessionSelect}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--pfm-status-success,#166a4f)]" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{t('simulation2.help.tutorial.mockSession')}</span>
              <span className="shrink-0 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.help.tutorial.mockNow')}</span>
            </button>
          </div>
          <div className="ml-10 border-l border-[var(--pfm-border,#e2e8f0)] pl-2">
            <div className="flex min-h-10 items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 text-[0.8125rem]">
              <span className="truncate">PFM-873K</span>
              <span className="text-[0.6875rem] text-[var(--pfm-status-success,#166a4f)]">{t('simulation2.help.tutorial.mockDraftShort')}</span>
            </div>
          </div>
          <div className="flex min-h-11 items-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] px-11 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.help.tutorial.mockPreviousSession')}
          </div>
        </div>
      </div>
    </div>
  );
}

function TutorialParameterPanel({
  gradientEnabled,
  onGradientChange,
}: {
  gradientEnabled: boolean;
  onGradientChange: () => void;
}) {
  const { t } = useOptionalLanguage();

  return (
    <div className={parameterStyles.parameterContainer}>
      <section>
        <div className={parameterStyles.sectionHeader}>
          <h2 className={parameterStyles.sectionHeaderTitle}>{t('simulation2.help.tutorial.mockBasicConditions')}</h2>
          <span className={parameterStyles.sectionHeaderMeta}>{t('simulation2.help.tutorial.mockFieldCount')}</span>
        </div>
        <div className={parameterStyles.parameterBody}>
          <div className={parameterStyles.catalogParameterGrid}>
            <div className={parameterStyles.catalogParameterField} data-field-size="medium">
              <Label className={parameterStyles.parameterFieldLabel}>{t('simulation2.help.tutorial.mockTemperature')}</Label>
              <Input readOnly value="873" className="h-9" />
              <span className={parameterStyles.parameterIdentityMeta}>(TEMP)</span>
            </div>
            <div className={parameterStyles.catalogParameterField} data-field-size="wide">
              <Label className={parameterStyles.parameterFieldLabel}>{t('simulation2.help.tutorial.mockGrid')}</Label>
              <Input readOnly value="256 × 128 × 1" className="h-9" />
              <span className={parameterStyles.parameterIdentityMeta}>(NXYZ)</span>
            </div>
            <div className={parameterStyles.parameterSubsectionHeader}>{t('simulation2.help.tutorial.mockOptionalPhysics')}</div>
            <div className={parameterStyles.catalogParameterField} data-field-size="wide">
              <Label className={parameterStyles.parameterFieldLabel}>{t('simulation2.help.tutorial.mockGradient')}</Label>
              <div
                className={parameterStyles.checkboxParameterControl}
                data-tutorial-target="parameterToggle"
              >
                <Checkbox
                  id="tutorial-temperature-gradient"
                  className="h-5 w-5"
                  checked={gradientEnabled}
                  onCheckedChange={onGradientChange}
                />
                <Label htmlFor="tutorial-temperature-gradient" className="text-xs text-[var(--pfm-text-muted,#64748b)]">
                  {gradientEnabled ? 'ON' : 'OFF'}
                </Label>
              </div>
              <span className={parameterStyles.parameterIdentityMeta}>(TEMP_GRADIENT_ENABLED)</span>
            </div>
            {gradientEnabled ? (
              <div className={parameterStyles.catalogParameterField} data-field-size="medium">
                <Label className={parameterStyles.parameterFieldLabel}>{t('simulation2.help.tutorial.mockGradientMagnitude')}</Label>
                <Input readOnly value="12" className="h-9" />
                <span className={parameterStyles.parameterIdentityMeta}>(TEMP_GRADIENT)</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function StaticContextSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className={contextSectionStyles.section}>
      <div className={contextSectionStyles.header}>
        <h3 className={contextSectionStyles.heading}>
          <button type="button" className={contextSectionStyles.trigger} aria-expanded="true">
            <ChevronRight className={contextSectionStyles.chevron} aria-hidden="true" />
            <span className={contextSectionStyles.title}>{title}</span>
          </button>
        </h3>
      </div>
      <div className={contextSectionStyles.content}>{children}</div>
    </section>
  );
}

function TutorialVisualizationContext({
  analysisComplete,
  onAnalysis,
  runProgress,
}: {
  analysisComplete: boolean;
  onAnalysis: () => void;
  runProgress: ReactNode;
}) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <ContextInformationDisclosure
        className="shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3"
        previewLabel={t('simulation2.results.overview')}
        heading={<h2 className="text-base font-semibold tracking-tight">{t('simulation2.tabs.visualization')}</h2>}
      >
        <dl className="space-y-2 text-xs">
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">Result UUID</dt><dd className="font-mono">tutorial-result-01</dd></div>
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.help.tutorial.mockStatus')}</dt><dd>{t('simulation2.status.completed')}</dd></div>
        </dl>
      </ContextInformationDisclosure>
      <div className="min-h-0 flex-1 overflow-auto">
        {runProgress}
        <StaticContextSection title={t('simulation2.visualization.resultSelectorLabel')}>
          <Select defaultValue="tutorial-job-01">
            <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="tutorial-job-01">PFM-873K · Job 01</SelectItem></SelectContent>
          </Select>
        </StaticContextSection>
        <StaticContextSection title={t('simulation2.context.viewerTools')}>
          <div className="space-y-6">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold">{t('simulation2.context.fieldSelection')}</h4>
              <Select defaultValue="phase-field">
                <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="phase-field">{t('simulation2.help.tutorial.mockPhaseField')}</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-2 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5">
              <h4 className="text-xs font-semibold">{t('simulation2.help.tutorial.mockAnalysisTool')}</h4>
              <Select defaultValue="probe">
                <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="probe">{t('simulation2.help.tutorial.mockProbe')}</SelectItem></SelectContent>
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-9 w-full text-xs"
                data-tutorial-target="analysis"
                onClick={onAnalysis}
              >
                <BarChart3 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                {t('simulation2.help.tutorial.mockProbe')}
              </Button>
              {analysisComplete ? (
                <div className="border-l-2 border-[var(--pfm-status-success,#166a4f)] bg-[var(--pfm-status-success-soft,#edf8f3)] px-3 py-2 text-xs text-[var(--pfm-status-success,#166a4f)]">
                  {t('simulation2.help.tutorial.mockAnalysisResult')}
                </div>
              ) : null}
            </div>
          </div>
        </StaticContextSection>
      </div>
    </div>
  );
}

function TutorialViewer({
  timelineMoved,
  onTimelineMove,
  statusPortalElement,
}: {
  timelineMoved: boolean;
  onTimelineMove: () => void;
  statusPortalElement: HTMLDivElement | null;
}) {
  const { t } = useOptionalLanguage();
  const timestep = timelineMoved ? 60 : 0;
  const [optimizationSettings, setOptimizationSettings] = useState<VtkOptimizationSettings>({
    cacheCompressionMode: 'balanced',
    cacheRetentionPolicy: 'retain-across-results',
    cacheStrategy: 'next-first',
    geometryDetail: 'balanced',
    indexedDbCacheSizeGiB: 4,
    renderingBackend: 'auto',
    renderResolutionScale: 1,
  });

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#f3f4f6]">
      <VtkViewerToolbar
        ariaLabel={t('simulation2.vtk.viewerControls')}
        showAdvancedLabel={t('simulation2.vtk.showAdvancedControls')}
        hideAdvancedLabel={t('simulation2.vtk.hideAdvancedControls')}
      >
        {({ advancedControlClassName, controlIds, mobileDisclosure }) => (
          <>
            <div className="flex w-full min-w-0 flex-nowrap items-center gap-2 overflow-x-auto">
              <Select defaultValue="phase-field">
                <SelectTrigger className="h-9 w-[168px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="phase-field">{t('simulation2.help.tutorial.mockPhaseField')}</SelectItem></SelectContent>
              </Select>
              <VtkOptimizationSettingsPanel
                renderingCapabilities={{
                  status: 'ready',
                  webgl: true,
                  webgpu: false,
                  webGpuUnavailableReason: 'api-unavailable',
                }}
                settings={optimizationSettings}
                onCacheCompressionModeChange={cacheCompressionMode => setOptimizationSettings(
                  current => ({ ...current, cacheCompressionMode }),
                )}
                onCacheRetentionPolicyChange={cacheRetentionPolicy => setOptimizationSettings(
                  current => ({ ...current, cacheRetentionPolicy }),
                )}
                onCacheStrategyChange={cacheStrategy => setOptimizationSettings(
                  current => ({ ...current, cacheStrategy }),
                )}
                onGeometryDetailChange={geometryDetail => setOptimizationSettings(
                  current => ({ ...current, geometryDetail }),
                )}
                onIndexedDbCacheSizeGiBChange={indexedDbCacheSizeGiB => setOptimizationSettings(
                  current => ({ ...current, indexedDbCacheSizeGiB }),
                )}
                onRenderingBackendChange={renderingBackend => setOptimizationSettings(
                  current => ({ ...current, renderingBackend }),
                )}
                onRenderResolutionScaleChange={renderResolutionScale => setOptimizationSettings(
                  current => ({ ...current, renderResolutionScale }),
                )}
              />
              {mobileDisclosure}
              <div id={controlIds.settings} className={advancedControlClassName}>
                <Select defaultValue="surface">
                  <SelectTrigger className="h-9 w-[104px] shrink-0 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="surface">{t('simulation2.vtk.renderMode.surface')}</SelectItem></SelectContent>
                </Select>
              </div>
              <div id={controlIds.camera} className={`flex items-center gap-1 ${advancedControlClassName}`}>
                <Button type="button" variant="outline" size="icon" className="h-9 w-9"><RefreshCw className="h-4 w-4" /></Button>
              </div>
            </div>
            <div
              data-tutorial-target="timeline"
              className="flex w-full min-w-0 flex-nowrap items-center gap-1.5 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-1"
              onPointerDown={onTimelineMove}
            >
              <Slider
                aria-label={t('simulation2.viewerControl.timestep')}
                className="min-w-[96px] flex-1 basis-[140px]"
                min={0}
                max={100}
                step={1}
                value={[timestep]}
                onValueChange={() => undefined}
              />
              <span className="shrink-0 whitespace-nowrap px-1 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">101 {t('simulation2.vtk.statusTimestepCount')}</span>
              <div id={controlIds.directTimestep} className={`flex items-center gap-1 ${advancedControlClassName}`}>
                <Input readOnly value={timestep} className="h-9 w-20 px-2 text-xs font-mono" />
                <Button type="button" variant="outline" size="icon" className="h-9 w-12"><Check className="h-4 w-4" /></Button>
              </div>
              <Button type="button" variant="outline" size="icon" className="h-9 w-9"><SkipBack className="h-4 w-4" /></Button>
              <Button type="button" variant="outline" size="icon" className="h-9 w-9"><SkipForward className="h-4 w-4" /></Button>
            </div>
          </>
        )}
      </VtkViewerToolbar>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#f3f4f6]">
        <svg viewBox="0 0 900 520" className="h-full w-full" role="img" aria-label={t('simulation2.help.tutorial.mockViewerGraphic')}>
          <defs>
            <radialGradient id="tutorial-actual-phase-a"><stop stopColor="#fde047" /><stop offset="1" stopColor="#22c55e" /></radialGradient>
            <radialGradient id="tutorial-actual-phase-b"><stop stopColor="#38bdf8" /><stop offset="1" stopColor="#1d4ed8" /></radialGradient>
          </defs>
          <g opacity="0.32" stroke="#64748b" strokeWidth="1">
            {Array.from({ length: 13 }, (_, index) => <path key={`v-${index}`} d={`M${90 + index * 60} 60V460`} />)}
            {Array.from({ length: 7 }, (_, index) => <path key={`h-${index}`} d={`M90 ${80 + index * 60}H810`} />)}
          </g>
          <ellipse cx={timelineMoved ? 350 : 300} cy="255" rx="170" ry="120" fill="url(#tutorial-actual-phase-a)" opacity="0.9" />
          <ellipse cx={timelineMoved ? 580 : 540} cy="270" rx="150" ry="105" fill="url(#tutorial-actual-phase-b)" opacity="0.82" />
          <path d="M130 360 C270 290 360 410 510 330 S700 290 770 350" fill="none" stroke="#a78bfa" strokeWidth="9" opacity="0.86" />
        </svg>
        <div className="absolute left-3 top-3 rounded border border-white/20 bg-black/55 px-2 py-1 font-mono text-[0.625rem] text-white">X&nbsp;&nbsp;Y&nbsp;&nbsp;Z</div>
        <div className="absolute right-4 top-16 h-32 w-3 rounded-sm bg-gradient-to-b from-yellow-300 via-emerald-500 to-indigo-800" />
      </div>
      {statusPortalElement ? createPortal(
        <div className="flex h-full min-w-0 items-center gap-3 overflow-hidden px-2 text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
          <span className="whitespace-nowrap font-mono">{t('simulation2.vtk.statusTimestep')} {timestep} / 100</span>
          <span className="whitespace-nowrap">{t('simulation2.visualization.currentResultPrefix')} Result <span className="font-mono">7f32ab10</span></span>
          <span className="whitespace-nowrap">{t('simulation2.vtk.statusCaching')} <span className="font-mono tabular-nums">{timelineMoved ? '61' : '8'}/101</span></span>
          <span className="whitespace-nowrap">{t('simulation2.vtk.statusPoints')} 75,300 / {t('simulation2.vtk.statusSource')} 274,500</span>
        </div>,
        statusPortalElement,
      ) : null}
    </div>
  );
}

export function WorkbenchTutorialMockSurface({
  activeTab,
  chatInput,
  chatMessages,
  gradientEnabled,
  visualizationOpen,
  timelineMoved,
  analysisComplete,
  onWorkspaceTrigger,
  onSessionSelect,
  onChatInputChange,
  onChatSend,
  onTabChange,
  onGradientChange,
  onRun,
  onTimelineMove,
  onAnalysis,
}: WorkbenchTutorialMockSurfaceProps) {
  const { language, t } = useOptionalLanguage();
  const mobile = useMobileWorkbenchPresentation();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [parameterSectionId, setParameterSectionId] = useState('process-conditions');
  const [statusPortalElement, setStatusPortalElement] = useState<HTMLDivElement | null>(null);
  const [jobLogOpen, setJobLogOpen] = useState(false);

  useEffect(() => {
    // The next target lives in the compact drawer; opening only the mock never changes saved panels.
    if (timelineMoved) surfaceRef.current?.querySelector('[data-pfm-workbench]')?.dispatchEvent(new Event('pfm-open-analysis'));
  }, [timelineMoved]);

  return (
    <div
      ref={surfaceRef}
      className={styles.actualWorkbenchHost}
      onClickCapture={(event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const sidebarTrigger = target.closest<HTMLElement>('[data-pfm-sidebar-toggle]');
        const triggerKind = sidebarTrigger?.dataset.pfmSidebarToggle;
        if (triggerKind === 'navigation' || triggerKind === 'drawer') {
          onWorkspaceTrigger(triggerKind);
        }
      }}
    >
      <PfmWorkbenchLayout
        disclosurePersistenceEnabled={false}
        idPrefix="pfm-tutorial-workbench"
        sidebarEdgeRevealEnabled={activeTab === 'chat'}
        contextPanelEnabled={activeTab === 'results' || activeTab === 'nodeMonitoring'}
        toolbarActions={(
          <>
            <WorkbenchSecondaryActions onRefresh={() => undefined} />
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)]">
              <CircleHelp className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)]">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-9 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1440px]:inline">{t('logout')}</span>
            </Button>
          </>
        )}
        sidebar={<TutorialWorkspaceSidebar onSessionSelect={onSessionSelect} />}
        contextPanel={(
          <ContextPanel
            activeTab={activeTab}
            visualizationPanel={(
              <TutorialVisualizationContext
                analysisComplete={analysisComplete}
                onAnalysis={onAnalysis}
                runProgress={(
                  <RunProgressSection
                    simulationId="tutorial-simulation-01"
                    jobId={visualizationOpen ? 'tutorial-job-01' : null}
                    statusLabel={visualizationOpen ? t('simulation2.status.completed') : t('simulation2.status.draft')}
                    events={[]}
                    isWorkflowPending={false}
                    showRunProgress={false}
                    workflowError={null}
                  />
                )}
              />
            )}
            nodeMonitoringPanel={null}
          />
        )}
      >
        {({ navigationLeadingAction, navigationTrailingActions, isWorkbenchFullscreen, onToggleWorkbenchFullscreen }) => (
          <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <WorkbenchTabs
                isMobilePresentation={Boolean(mobile)}
                layoutPersistenceEnabled={false}
                activeTab={activeTab}
                isVisualizationFullscreen={isWorkbenchFullscreen}
                simulationStatus={visualizationOpen ? 'completed' : 'draft'}
                onTabChange={onTabChange}
                navigationLeadingAction={navigationLeadingAction}
                navigationTrailingActions={navigationTrailingActions}
                showNodeMonitoringTab
                nodeMonitoringView={(
                  <div className="rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-4 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.tabs.nodes')}
                  </div>
                )}
                chatView={(
                  <ChatPanel
                    className="h-full min-h-0"
                    isActive={activeTab === 'chat'}
                    messages={chatMessages}
                    isWorkflowActive
                    displayNickname={language === 'ko' ? '사용자' : 'User'}
                    examplePrompts={[]}
                    isMessagePending={false}
                    isSendBlocked={false}
                    isAwaitingAssistantResponse={false}
                    chatSessionId="tutorial-session-01"
                    input={chatInput}
                    messageInputId="pfm-tutorial-chat-message"
                    onInputChange={onChatInputChange}
                    currentSession={{
                      sessionId: 'tutorial-session-01',
                      title: t('simulation2.help.tutorial.mockSession'),
                      status: 'active',
                      linkedSimulationId: 'tutorial-simulation-01',
                      createdAt: '2026-01-01T00:00:00Z',
                      updatedAt: '2026-01-01T00:00:00Z',
                    }}
                    isBackendActionPending
                    onDeleteSessionStarted={() => undefined}
                    onDeleteSessionFailed={() => undefined}
                    onDeletedSession={() => undefined}
                    onRenamedSession={() => undefined}
                    onSendMessage={onChatSend}
                    onRestoreFailedMessage={() => undefined}
                    canRateAssistantMessages={false}
                  />
                )}
                parameterView={(
                  <ParametersWorkbenchView
                    layoutPersistenceEnabled={false}
                    parameterNavigation={({ collapsed, onCollapsedChange }) => (
                      <ParameterSectionTabs
                        sections={PARAMETER_SECTIONS.map(section => ({
                          ...section,
                          label: language === 'ko' ? section.label : ({
                            'input-setup': 'Input setup',
                            'process-conditions': 'Process conditions',
                            'domain-grid': 'Domain and grid',
                            'output-configuration': 'Output configuration',
                          }[section.id] ?? section.label),
                        }))}
                        activeSectionId={parameterSectionId}
                        idPrefix="tutorial-parameters"
                        ariaLabel={t('simulation2.help.tutorial.mockSections')}
                        collapsed={collapsed}
                        onCollapsedChange={onCollapsedChange}
                        onSectionChange={setParameterSectionId}
                      />
                    )}
                    parameterPanel={<TutorialParameterPanel gradientEnabled={gradientEnabled} onGradientChange={onGradientChange} />}
                    inputPayloadImportError={null}
                    hasParameters
                    isLoading={false}
                    isSaveParametersDisabled={false}
                    isSaveParametersPending={false}
                    onSaveParameters={() => undefined}
                    onCreateManualDraft={() => undefined}
                    onImportInputPayloadFile={() => undefined}
                    onShowChat={() => onTabChange('chat')}
                  />
                )}
                visualizationView={(
                  <VisualizationWorkbenchView
                    showVisualization={visualizationOpen}
                    isFullscreen={isWorkbenchFullscreen}
                    preparationState={{ phase: 'idle', resultId: visualizationOpen ? 'tutorial-result-01' : null, startedAt: null, lastCheckedAt: null, lastError: null }}
                    onStatusPortalElementChange={setStatusPortalElement}
                    onToggleFullscreen={onToggleWorkbenchFullscreen}
                  >
                    <TutorialViewer timelineMoved={timelineMoved} onTimelineMove={onTimelineMove} statusPortalElement={statusPortalElement} />
                  </VisualizationWorkbenchView>
                )}
                resultFooter={(
                  <div className="shrink-0 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-start">
                      <p className="text-xs text-[var(--pfm-status-success,#166a4f)] sm:mr-auto">
                        {visualizationOpen ? t('simulation2.help.tutorial.mockResultReady') : t('simulation2.parameters.runReady')}
                      </p>
                      <div className="flex min-h-11 w-full shrink-0 sm:w-auto">
                        <Button
                          type="button"
                          className="min-h-11 min-w-0 flex-1 rounded-r-none bg-[var(--pfm-primary,#07539a)] px-5 font-semibold text-white hover:brightness-95 sm:flex-none"
                          data-tutorial-target="run"
                          title={t('simulation2.runMode.automatic')}
                          onClick={onRun}
                        >
                          <Play className="mr-2 h-4 w-4" aria-hidden="true" />
                          {t('simulation2.toolbar.start')}
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              className="min-h-11 w-11 shrink-0 rounded-l-none border-l border-white/35 bg-[var(--pfm-primary,#07539a)] px-0 text-white hover:brightness-95"
                              aria-label={t('simulation2.runMode.openMenu')}
                            >
                              <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="min-w-64 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-1.5 shadow-[var(--pfm-shadow-overlay)]"
                          >
                            <DropdownMenuItem
                              className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
                              onSelect={onRun}
                            >
                              <Play className="h-4 w-4" aria-hidden="true" />
                              {t('simulation2.runMode.automatic')}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm">
                              <ServerCog className="h-4 w-4" aria-hidden="true" />
                              {t('simulation2.runMode.manualMpi')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
                )}
              />
            </div>
            {activeTab === 'results' && !isWorkbenchFullscreen ? (
              <JobLogConsolePanel
                open={jobLogOpen}
                onOpenChange={setJobLogOpen}
                jobId={visualizationOpen ? 'tutorial-job-01' : null}
                jobTargets={[]}
                selectedJobTargetId={null}
                automaticJobTargetId={null}
                isJobTargetsLoading={false}
                jobTargetsError={null}
                data={null}
                error={null}
                olderError={null}
                isLoading={false}
                isRefreshing={false}
                isLoadingOlder={false}
                isFollowing={false}
                hasOlder={false}
                olderLoadVersion={0}
                onJobTargetChange={() => undefined}
                onRefresh={() => undefined}
                onLoadOlder={async () => false}
              />
            ) : null}
          </div>
        )}
      </PfmWorkbenchLayout>
    </div>
  );
}
