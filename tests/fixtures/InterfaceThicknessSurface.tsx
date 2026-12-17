import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { AnalysisShortcuts } from '@/components/simulation/viewer/analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { GlobalUITooltip } from '@/components/ui/GlobalUITooltip';
import { DEFAULT_UI_PREFERENCES } from '@/components/simulation/workbench/preferences/uiPreferences';
import { createUITokens } from '@/components/simulation/workbench/preferences/uiScale';
import { getResponsiveLayout } from '@/components/simulation/workbench/preferences/responsiveLayout';
import { useWorkbenchSettingsState, WorkbenchSettingsContext } from '@/components/simulation/workbench/useWorkbenchSettings';

// 로컬 browser contract fixture의 토큰이며 실제 서비스 계정과 연결되지 않는다.
sessionStorage.setItem('access_token', 'interface-thickness-browser-test');
const root = document.documentElement;
root.dataset.uiPreferences = 'true';
root.dataset.uiLayout = getResponsiveLayout(innerWidth, innerHeight);
const tokens = createUITokens(DEFAULT_UI_PREFERENCES, {
  width: innerWidth, height: innerHeight, availableWidth: innerWidth, availableHeight: innerHeight,
  devicePixelRatio, coarsePointer: matchMedia('(pointer: coarse)').matches,
});
Object.entries(tokens).forEach(([name, value]) => root.style.setProperty(name, value));

function ShortcutSurface() {
  const settings = useWorkbenchSettingsState();
  const controller = useAnalysisWorkspace(null, 'fixture', null);
  const mobile = useMobileWorkbenchPresentation();
  const [expanded, setExpanded] = useState(true);
  return <WorkbenchSettingsContext.Provider value={settings}>
    <main style={{ position: 'absolute', top: 50, right: 8 }}>
      <GlobalUITooltip enabled={!mobile} delay={DEFAULT_UI_PREFERENCES.tooltipDelay} />
      {mobile !== undefined && <AnalysisShortcuts controller={controller} isMobile={mobile}
        expanded={expanded} onExpandedChange={setExpanded} thicknessResultId="fixture" />}
    </main>
  </WorkbenchSettingsContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<ShortcutSurface />);
