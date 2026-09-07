'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

import type { ChatMessage } from '@/components/pages/simulation/simulation2/workflowTypes';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import type { WorkbenchTab } from './types';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { WorkbenchTutorialMockSurface } from './WorkbenchTutorialMockSurface';
import {
  WorkbenchTutorialSpotlight,
  useTutorialSpotlightLayout,
} from './WorkbenchTutorialSpotlight';
import {
  WORKBENCH_TUTORIAL_STEPS,
  type TutorialTarget,
} from './workbenchTutorialSteps';
import styles from './WorkbenchTutorialDialog.module.css';

interface WorkbenchTutorialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function joinClassNames(...classNames: Array<string | false>): string {
  return classNames.filter(Boolean).join(' ');
}

export function WorkbenchTutorialDialog({
  open,
  onOpenChange,
}: WorkbenchTutorialDialogProps) {
  const { t } = useOptionalLanguage();
  const mobile = useMobileWorkbenchPresentation();
  const [stepIndex, setStepIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
  const [chatInput, setChatInput] = useState(() => t('simulation2.help.tutorial.mockLlmPrompt'));
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [gradientEnabled, setGradientEnabled] = useState(false);
  const [visualizationOpen, setVisualizationOpen] = useState(false);
  const [timelineMoved, setTimelineMoved] = useState(false);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const currentStep = WORKBENCH_TUTORIAL_STEPS[stepIndex];
  const isComplete = currentStep.target === null;
  const progressPercent = Math.round(((stepIndex + 1) / WORKBENCH_TUTORIAL_STEPS.length) * 100);
  const spotlightLayout = useTutorialSpotlightLayout(currentStep.target);

  useEffect(() => {
    if (currentStep.target === 'parameterToggle') setActiveTab(mobile ? 'parameters' : 'chat');
  }, [currentStep.target, mobile]);

  const resetTutorial = () => {
    setStepIndex(0);
    setActiveTab('chat');
    setChatInput(t('simulation2.help.tutorial.mockLlmPrompt'));
    setChatMessages([]);
    setGradientEnabled(false);
    setVisualizationOpen(false);
    setTimelineMoved(false);
    setAnalysisComplete(false);
  };

  useEffect(() => {
    if (open) resetTutorial();
    // Translation is read again the next time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const completeTarget = (target: TutorialTarget, update?: () => void) => {
    if (currentStep.target !== target) return;
    update?.();
    setStepIndex(current => Math.min(current + 1, WORKBENCH_TUTORIAL_STEPS.length - 1));
  };

  const handleTabChange = (tab: WorkbenchTab) => {
    if (tab === 'results') {
      completeTarget('results', () => setActiveTab(tab));
      return;
    }
    setActiveTab(tab);
  };

  const handleChatSend = () => {
    completeTarget('llm', () => {
      const timestamp = new Date();
      setChatMessages([
        {
          id: 'tutorial-user-message',
          role: 'user',
          content: chatInput,
          timestamp,
          deliveryStatus: 'sent',
          processingStatus: 'completed',
        },
        {
          id: 'tutorial-assistant-message',
          role: 'assistant',
          content: t('simulation2.help.tutorial.mockLlmResult'),
          timestamp,
          deliveryStatus: 'sent',
          processingStatus: 'completed',
        },
      ]);
      setChatInput('');
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={styles.dialogContent} data-ui-dialog-layout="fullscreen" data-testid="pfm-mock-tutorial">
        <div className={styles.dialogHeader}>
          <DialogHeader className="min-w-0 space-y-0 text-left">
            <DialogTitle className="truncate text-base">{t('simulation2.help.tutorial.title')}</DialogTitle>
            <DialogDescription className="truncate text-xs">
              {t('simulation2.help.tutorial.description')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex shrink-0 items-center gap-3">
            <span className={styles.practiceBadge}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t('simulation2.help.tutorial.practiceMode')}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t('simulation2.help.tutorial.quit')}
            </Button>
          </div>
        </div>

        <div ref={spotlightLayout.viewportRef} className={styles.tutorialViewport}>
          <WorkbenchTutorialMockSurface
            activeTab={activeTab}
            chatInput={chatInput}
            chatMessages={chatMessages}
            gradientEnabled={gradientEnabled}
            visualizationOpen={visualizationOpen}
            timelineMoved={timelineMoved}
            analysisComplete={analysisComplete}
            onWorkspaceTrigger={trigger => completeTarget(
              trigger === 'navigation' ? 'workspace' : 'workspaceClose',
            )}
            onSessionSelect={() => completeTarget('session')}
            onChatInputChange={setChatInput}
            onChatSend={handleChatSend}
            onTabChange={handleTabChange}
            onGradientChange={() => completeTarget('parameterToggle', () => setGradientEnabled(true))}
            onRun={() => completeTarget('run', () => setVisualizationOpen(true))}
            onTimelineMove={() => completeTarget('timeline', () => setTimelineMoved(true))}
            onAnalysis={() => completeTarget('analysis', () => setAnalysisComplete(true))}
          />

          {!isComplete
            ? <WorkbenchTutorialSpotlight rect={spotlightLayout.rect} />
            : <div className={styles.completeShield} />}

          <aside
            style={{ maxHeight: spotlightLayout.guideMaxHeight }}
            className={joinClassNames(
              styles.guideCard,
              spotlightLayout.guideHorizontalClassName,
              spotlightLayout.guideVerticalClassName,
            )}
            aria-live="polite"
            aria-atomic="true"
          >
            <div className={styles.guideProgress}>
              <div className={styles.guideProgressValue} style={{ width: `${progressPercent}%` }} />
            </div>
            <div className={styles.guideStepRail} aria-hidden="true">
              {WORKBENCH_TUTORIAL_STEPS.map((step, index) => (
                <span
                  key={step.titleKey}
                  className={joinClassNames(
                    styles.guideStepDot,
                    index < stepIndex && styles.guideStepDotComplete,
                    index === stepIndex && styles.guideStepDotCurrent,
                  )}
                />
              ))}
            </div>
            <div className={styles.guideEyebrow}>
              {t('simulation2.help.tutorial.progress')
                .replace('{current}', String(stepIndex + 1))
                .replace('{total}', String(WORKBENCH_TUTORIAL_STEPS.length))}
            </div>
            <h3 className={styles.guideTitle}>{t(currentStep.titleKey)}</h3>
            <p className={styles.guideBody}>{t(currentStep.bodyKey)}</p>
            <div className={styles.guideDetails}>
              <strong>{t('simulation2.help.tutorial.detailsLabel')}</strong>
              <ul>
                {currentStep.detailKeys.map(detailKey => <li key={detailKey}>{t(detailKey)}</li>)}
              </ul>
            </div>
            {!isComplete ? (
              <>
                <p className={styles.guideSafety}>{t('simulation2.help.tutorial.mockOnlyNotice')}</p>
                <p className={styles.guideHint}>{t('simulation2.help.tutorial.clickHint')}</p>
              </>
            ) : (
              <div className={styles.guideActions}>
                <Button type="button" variant="outline" size="sm" onClick={resetTutorial}>
                  {t('simulation2.help.tutorial.restart')}
                </Button>
                <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
                  {t('simulation2.help.tutorial.finish')}
                </Button>
              </div>
            )}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
