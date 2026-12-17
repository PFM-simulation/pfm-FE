'use client';

import { Children, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, Plus, Power, RotateCcw, Trash2, Wrench } from 'lucide-react';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import { ANALYSIS_CATEGORIES, analysisToolRegistry, analysisTools } from './analysisRegistry';
import type { AnalysisType, LegacyAnalysisType } from './analysisTypes';
import type { AnalysisWorkspaceController } from './useAnalysisWorkspace';
import { AnalysisControls } from './AnalysisControls';
import { AnalysisResults } from './AnalysisResults';
import { VtkToolHelpPreview } from '../VtkToolHelpPreview';
import { ANALYSIS_HELP_STEPS } from './analysisHelp';
import { useVisualizationDownloadAvailability } from '../downloads/VisualizationDownloadAvailability';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InterfaceThicknessShortcut } from '@/components/simulation/interface-thickness/InterfaceThicknessShortcut';
import styles from './AnalysisWorkspace.module.css';

/** Slot boundary retaining existing controls without duplicating their renderer or state. */
export function AnalysisLegacyContent({ children }: { type: LegacyAnalysisType; children: ReactNode }) { return <>{children}</>; }

export function AnalysisWorkspace({ controller, model, children, onLegacyReset, onDownload }: { controller: AnalysisWorkspaceController; model: VtkRectilinearPointCloud | null; children: ReactNode; onLegacyReset: (type: LegacyAnalysisType) => void; onDownload?: (id: string, format: 'csv' | 'json') => void }) {
  const downloadsEnabled = useVisualizationDownloadAvailability();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const availableTools = downloadsEnabled ? analysisTools : analysisTools.filter(tool => tool.type !== 'export');
  const visibleInstances = downloadsEnabled ? controller.instances : controller.instances.filter(instance => instance.type !== 'export');
  const visibleRecent = downloadsEnabled ? controller.recent : controller.recent.filter(type => type !== 'export');
  const existingTypes = new Set(visibleInstances.map(instance => instance.type));
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { root.current?.querySelector(`[data-analysis-id="${controller.focusedId}"]`)?.scrollIntoView?.({ block: 'nearest' }); }, [controller.focusedId]);
  useEffect(() => {
    const workbench = root.current?.closest('[data-pfm-workbench]');
    let frame: number | null = null;
    // 같은 카드를 다시 열어도 패널과 도구 영역이 펼쳐진 다음 카드 위치를 보여 준다.
    const revealFocusedCard = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = null;
        root.current?.querySelector('[data-focused="true"]')?.scrollIntoView?.({ block: 'nearest' });
      });
    };
    workbench?.addEventListener('pfm-open-analysis', revealFocusedCard);
    return () => {
      workbench?.removeEventListener('pfm-open-analysis', revealFocusedCard);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, []);
  const slots = new Map<LegacyAnalysisType, ReactNode>();
  Children.forEach(children, child => { if (isValidElement<{ type: LegacyAnalysisType; children: ReactNode }>(child) && child.type === AnalysisLegacyContent) slots.set(child.props.type, child.props.children); });
  const originalFields = model?.scalarArrays.map(field => field.name) ?? [];
  const derivedFields = Object.values(controller.outcomes).flatMap(outcome => outcome.result?.derived ? [outcome.result.derived.name] : []);
  const controlModel = model ? { ...model, scalarArrays: [...model.scalarArrays, ...Object.values(controller.outcomes).flatMap(outcome => outcome.result?.derived ? [outcome.result.derived] : [])] } : null;
  const add = (type: AnalysisType) => { controller.add(type); setMenuOpen(false); setQuery(''); };
  return <div className={styles.workspace} ref={root} data-analysis-workspace="true">
    <button type="button" className={styles.add} aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}><Plus size={15} /> 분석 추가</button>
    {menuOpen && <div className={styles.menu} onKeyDown={event => { if (event.key === 'Escape') { setMenuOpen(false); event.stopPropagation(); } }}>
      <input aria-label="분석 도구 검색" placeholder="분석 도구 검색..." value={query} onChange={event => setQuery(event.target.value)} autoFocus />
      <div className={styles.menuList}>
        {!query && visibleRecent.length > 0 && <section><h4>최근 사용</h4>{visibleRecent.map(type => <button type="button" key={type} disabled={existingTypes.has(type)} title={existingTypes.has(type) ? '이미 추가된 분석항목입니다.' : analysisToolRegistry[type].description} onClick={() => add(type)}>{analysisToolRegistry[type].name}{existingTypes.has(type) && <small>추가됨</small>}</button>)}</section>}
        {Object.entries(ANALYSIS_CATEGORIES).map(([category, name]) => {
          const matches = availableTools.filter(tool => tool.category === category && `${tool.name} ${tool.description}`.toLowerCase().includes(query.toLowerCase()));
          return matches.length > 0 && <section key={category}><h4>{name}</h4>{matches.map(tool => <button type="button" key={tool.type} disabled={existingTypes.has(tool.type)} title={existingTypes.has(tool.type) ? '이미 추가된 분석항목입니다.' : tool.description} onClick={() => add(tool.type)}><tool.icon size={14} /><span>{tool.name}{existingTypes.has(tool.type) && ' · 추가됨'}<small>{tool.description}</small></span></button>)}</section>;
        })}
        {availableTools.every(tool => !`${tool.name} ${tool.description}`.toLowerCase().includes(query.toLowerCase())) && <p>검색 결과가 없습니다.</p>}
      </div>
    </div>}
    {!visibleInstances.length && <p className={styles.empty}>분석을 추가하세요. 여러 결과를 함께 유지할 수 있습니다.</p>}
    {visibleInstances.length > 0 && <>
      <div className={styles.displayActions} role="group" aria-label="분석 도구 표시 관리">
        <button type="button" onClick={() => controller.updateDisplay({ collapsed: false })}><ChevronDown size={16} /> 모두 펼치기</button>
        <button type="button" onClick={() => controller.updateDisplay({ collapsed: true })}><ChevronRight size={16} /> 모두 접기</button>
        <button type="button" onClick={() => controller.updateDisplay({ visible: true })}><Eye size={16} /> 모두 표시</button>
        <button type="button" onClick={() => controller.updateDisplay({ visible: false })}><EyeOff size={16} /> 모두 숨기기</button>
      </div>
      <p className={styles.help}>접기는 설정만 접고, 숨기기는 분석 결과를 화면에서 숨깁니다. 다시 표시해도 설정은 유지됩니다.</p>
      <p className={styles.help}>컬러바는 기본 화면 field 기준입니다. 다른 field의 분석 색상은 해당 field 범위를 사용합니다.</p>
    </>}
    {Children.toArray(children).filter(child => !isValidElement(child) || child.type !== AnalysisLegacyContent)}
    {Object.entries(ANALYSIS_CATEGORIES).map(([category, name]) => {
      const instances = visibleInstances.filter(instance => analysisToolRegistry[instance.type].category === category);
      if (!instances.length) return null;
      return <section key={category} className={styles.category} aria-label={name} data-analysis-category={category}>
        <h3 className={styles.categoryTitle}>{name}<span aria-label={`${instances.length}개 도구`}>{instances.length}</span></h3>
        {instances.map(instance => {
      const tool = analysisToolRegistry[instance.type];
      const outcome = controller.outcomes[instance.id];
      const reset = () => { controller.reset(instance.id); if (tool.legacy) onLegacyReset(tool.legacy); };
      return <section key={instance.id} className={styles.card} data-analysis-id={instance.id} data-focused={controller.focusedId === instance.id}>
        <header>
          <button type="button" className={styles.title} aria-expanded={!instance.collapsed} aria-controls={`${instance.id}-body`} title={`${tool.name} — ${instance.collapsed ? '펼치기' : '접기'}`} onClick={() => { controller.update(instance.id, { collapsed: !instance.collapsed }); controller.focus(instance.id); }}>
            {instance.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<tool.icon size={14} /><span>{tool.name}</span>
          </button>
          <VtkToolHelpPreview helpLabel={`${tool.name} 도움말`} content={{ title: tool.name, description: tool.description,
            steps: ANALYSIS_HELP_STEPS[instance.type], note: '전원 아이콘으로 분석을 켜고 끕니다. 눈 아이콘은 결과 표시만 바꾸며, 카드를 접어도 설정은 유지됩니다.' }} />
          <button type="button" className={styles.activation} aria-label={`${tool.name} 분석 활성화`} aria-pressed={instance.enabled}
            title={instance.enabled ? '활성 — 클릭하여 분석 끄기' : '비활성 — 클릭하여 분석 켜기'}
            onClick={() => controller.update(instance.id, { enabled: !instance.enabled })}><Power size={14} /></button>
          <button type="button" title={instance.visible ? '결과 숨기기' : '결과 표시'} aria-label={`${tool.name} 결과 표시`} aria-pressed={instance.visible} onClick={() => controller.update(instance.id, { visible: !instance.visible })}>{instance.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
          <button type="button" className={styles.delete} aria-label={`${tool.name} 삭제`} title="분석 삭제" onClick={() => { if (tool.legacy) onLegacyReset(tool.legacy); controller.remove(instance.id); }}><Trash2 size={14} /></button>
        </header>
        <div id={`${instance.id}-body`} hidden={instance.collapsed} className={styles.body}>
          <p className={styles.help}>{tool.description}</p>
          {tool.legacy ? <div hidden={!instance.visible}><fieldset disabled={!instance.enabled}>{slots.get(tool.legacy)}</fieldset></div> : <>
            <fieldset disabled={!instance.enabled}><AnalysisControls instance={instance} model={controlModel} fields={['calculator', 'gradient'].includes(instance.type) ? originalFields : [...originalFields, ...derivedFields]} onChange={config => controller.update(instance.id, { config })} onFieldChange={field => controller.update(instance.id, { field })} onPick={() => controller.focus(instance.id)} /></fieldset>
            {instance.enabled && !model && <p>결과 데이터가 로드되면 분석합니다.</p>}
            {instance.enabled && model && !outcome && <p role="status">계산 중…</p>}
            {instance.enabled && outcome?.error && <p role="alert" className={styles.error}>{outcome.error}</p>}
            {instance.enabled && instance.visible && outcome?.result && <AnalysisResults instance={instance} result={outcome.result} onDownload={onDownload ? format => onDownload(instance.id, format) : undefined} />}
          </>}
          <button type="button" onClick={reset}><RotateCcw size={13} /> 초기화</button>
        </div>
      </section>;
        })}
      </section>;
    })}
  </div>;
}

interface AnalysisShortcutsProps {
  controller: AnalysisWorkspaceController;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  isMobile?: boolean;
  thicknessResultId?: string | null;
}

/** 모바일은 기존 데스크톱 도구와 접힘 설정에 관계없이 두께 분석만 바로 연다. */
export function AnalysisShortcuts({
  controller, expanded, onExpandedChange, isMobile = false, thicknessResultId,
}: AnalysisShortcutsProps) {
  if (isMobile && !thicknessResultId) return null;
  const showToolbar = isMobile || expanded;
  return <div className={styles.shortcuts} data-mobile={isMobile} data-vtk-analysis-shortcuts={showToolbar ? 'expanded' : 'collapsed'}>
    {!isMobile && <button type="button" aria-label={expanded ? '분석 바로가기 접기' : '분석 바로가기 펼치기'} aria-expanded={expanded} onClick={() => onExpandedChange(!expanded)}><Wrench size={16} />{expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button>}
    {showToolbar && <div role="toolbar" aria-label="분석 도구 바로가기">
      {!isMobile && analysisTools.filter(tool => tool.shortcut && tool.type !== 'profile').map(tool => {
        const action = controller.instances.some(instance => instance.type === tool.type) ? '열기' : '추가';
        return <button key={tool.type} type="button" title={`${tool.name} ${action} — ${tool.description}`} aria-label={`${tool.name} ${action}`} onClick={event => { controller.add(tool.type); event.currentTarget.dispatchEvent(new CustomEvent('pfm-open-analysis', { bubbles: true })); }}><tool.icon size={16} /></button>;
      })}
      {thicknessResultId && <InterfaceThicknessShortcut key={thicknessResultId} resultId={thicknessResultId} />}
    </div>}
  </div>;
}

/** 기존 프로파일 설정과 선택 좌표를 유지하면서 캔버스에서 같은 분석을 연다. */
export function LineProfileShortcut({ controller, isMobile = false }: { controller: AnalysisWorkspaceController; isMobile?: boolean }) {
  const { t } = useOptionalLanguage();
  const profile = controller.instances.find(instance => instance.type === 'profile');
  const Icon = analysisToolRegistry.profile.icon;
  const isActive = !!profile?.enabled && profile.visible;

  return <button
    type="button"
    className={styles.profileShortcut}
    data-vtk-line-profile-shortcut="true"
    data-mobile={isMobile}
    aria-label={t('simulation2.vtk.profileShortcut')}
    aria-pressed={isActive}
    title={`${t('simulation2.vtk.profileShortcut')} — ${t(isMobile ? 'simulation2.vtk.profileTouchInstruction' : 'simulation2.vtk.profileShortcutInstruction')}`}
    onClick={event => {
      if (isActive && profile) {
        controller.update(profile.id, { enabled: false });
        if (controller.focusedId === profile.id) controller.focus(null);
        return;
      }
      controller.add('profile');
      // 숨겨 둔 프로파일도 이 진입점에서는 바로 사용할 수 있도록 표시한다.
      if (profile && !profile.visible) controller.update(profile.id, { visible: true });
      event.currentTarget.dispatchEvent(new CustomEvent('pfm-open-analysis', { bubbles: true }));
    }}
  >
    <Icon size={16} aria-hidden="true" />
  </button>;
}
