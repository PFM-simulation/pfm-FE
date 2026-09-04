export type TutorialTarget =
  | 'workspace'
  | 'session'
  | 'workspaceClose'
  | 'llm'
  | 'parameters'
  | 'parameterToggle'
  | 'results'
  | 'run'
  | 'timeline'
  | 'analysis';

export interface TutorialStep {
  target: TutorialTarget | null;
  titleKey: string;
  bodyKey: string;
  detailKeys: [string, string];
}

export const WORKBENCH_TUTORIAL_STEPS: TutorialStep[] = [
  {
    target: 'workspace',
    titleKey: 'simulation2.help.tutorial.stepWorkspaceTitle',
    bodyKey: 'simulation2.help.tutorial.stepWorkspaceBody',
    detailKeys: [
      'simulation2.help.tutorial.stepWorkspaceDetail1',
      'simulation2.help.tutorial.stepWorkspaceDetail2',
    ],
  },
  {
    target: 'session',
    titleKey: 'simulation2.help.tutorial.stepSessionTitle',
    bodyKey: 'simulation2.help.tutorial.stepSessionBody',
    detailKeys: [
      'simulation2.help.tutorial.stepSessionDetail1',
      'simulation2.help.tutorial.stepSessionDetail2',
    ],
  },
  {
    target: 'workspaceClose',
    titleKey: 'simulation2.help.tutorial.stepWorkspaceCloseTitle',
    bodyKey: 'simulation2.help.tutorial.stepWorkspaceCloseBody',
    detailKeys: [
      'simulation2.help.tutorial.stepWorkspaceCloseDetail1',
      'simulation2.help.tutorial.stepWorkspaceCloseDetail2',
    ],
  },
  {
    target: 'llm',
    titleKey: 'simulation2.help.tutorial.stepLlmTitle',
    bodyKey: 'simulation2.help.tutorial.stepLlmBody',
    detailKeys: [
      'simulation2.help.tutorial.stepLlmDetail1',
      'simulation2.help.tutorial.stepLlmDetail2',
    ],
  },
  {
    target: 'parameters',
    titleKey: 'simulation2.help.tutorial.stepParametersTitle',
    bodyKey: 'simulation2.help.tutorial.stepParametersBody',
    detailKeys: [
      'simulation2.help.tutorial.stepParametersDetail1',
      'simulation2.help.tutorial.stepParametersDetail2',
    ],
  },
  {
    target: 'parameterToggle',
    titleKey: 'simulation2.help.tutorial.stepEditTitle',
    bodyKey: 'simulation2.help.tutorial.stepEditBody',
    detailKeys: [
      'simulation2.help.tutorial.stepEditDetail1',
      'simulation2.help.tutorial.stepEditDetail2',
    ],
  },
  {
    target: 'results',
    titleKey: 'simulation2.help.tutorial.stepRunTabTitle',
    bodyKey: 'simulation2.help.tutorial.stepRunTabBody',
    detailKeys: [
      'simulation2.help.tutorial.stepRunTabDetail1',
      'simulation2.help.tutorial.stepRunTabDetail2',
    ],
  },
  {
    target: 'run',
    titleKey: 'simulation2.help.tutorial.stepRunTitle',
    bodyKey: 'simulation2.help.tutorial.stepRunBody',
    detailKeys: [
      'simulation2.help.tutorial.stepRunDetail1',
      'simulation2.help.tutorial.stepRunDetail2',
    ],
  },
  {
    target: 'timeline',
    titleKey: 'simulation2.help.tutorial.stepTimelineTitle',
    bodyKey: 'simulation2.help.tutorial.stepTimelineBody',
    detailKeys: [
      'simulation2.help.tutorial.stepTimelineDetail1',
      'simulation2.help.tutorial.stepTimelineDetail2',
    ],
  },
  {
    target: 'analysis',
    titleKey: 'simulation2.help.tutorial.stepAnalysisTitle',
    bodyKey: 'simulation2.help.tutorial.stepAnalysisBody',
    detailKeys: [
      'simulation2.help.tutorial.stepAnalysisDetail1',
      'simulation2.help.tutorial.stepAnalysisDetail2',
    ],
  },
  {
    target: null,
    titleKey: 'simulation2.help.tutorial.completeTitle',
    bodyKey: 'simulation2.help.tutorial.completeBody',
    detailKeys: [
      'simulation2.help.tutorial.completeDetail1',
      'simulation2.help.tutorial.completeDetail2',
    ],
  },
];
