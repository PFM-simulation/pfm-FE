import type { EditableManualParameterValue } from './workflowTypes';
import { summarizePhysicalConditions } from './physicalProfileSummary';
import { getManualParameterIdentityKey } from './simulationParameterMappers';

export interface ParameterProfileSource {
  alloyType: string | null;
  inputTemplate: string | null;
  language: 'en' | 'ko';
  parameterDefaults?: ReadonlyMap<string, string | null> | null;
  parameters: readonly EditableManualParameterValue[];
  thermodynamicDatabase: string | null;
}

export interface ParameterProfileDocument {
  configuredParameterCount: number;
  markdown: string;
  sectionCount: number;
  totalParameterCount: number;
}

interface ResolvedProfileParameter extends EditableManualParameterValue {
  resolvedValue: string;
}

const PROFILE_TEXT = {
  en: {
    alloyFamily: 'Alloy family',
    empty: 'No physical conditions are available to summarize yet.',
    inputTemplate: 'Input template',
    introduction: 'Physical system and experiment conditions, not a full parameter inventory. Blank values use template defaults. Values retain input notation; unspecified units and derived conditions are not inferred.',
    setup: 'Setup',
    thermodynamicDatabase: 'Thermodynamic database',
    title: 'Simulation Conditions',
    unspecified: 'Not specified',
  },
  ko: {
    alloyFamily: '합금 계열',
    empty: '아직 요약할 물리 조건이 없습니다.',
    inputTemplate: '입력 템플릿',
    introduction: '전체 파라미터 목록이 아닌 물리계와 실험 조건 요약입니다. 빈 값에는 템플릿 기본값을 사용합니다. 수치는 입력 표기를 보존하며 확인되지 않은 단위와 파생 조건은 추정하지 않습니다.',
    setup: '기본 설정',
    thermodynamicDatabase: '열역학 데이터베이스',
    title: '시뮬레이션 조건',
    unspecified: '지정되지 않음',
  },
} as const;

function toMarkdownInlineCode(value: string): string {
  const normalizedValue = value.replace(/\s+/g, ' ').trim();
  const backtickRuns = normalizedValue.match(/`+/g) ?? [];
  const fenceLength = Math.max(1, ...backtickRuns.map(run => run.length + 1));
  const fence = '`'.repeat(fenceLength);
  const needsPadding = normalizedValue.startsWith('`') || normalizedValue.endsWith('`');
  const codeValue = needsPadding ? ` ${normalizedValue} ` : normalizedValue;

  return `${fence}${codeValue}${fence}`;
}

function escapeMarkdownText(value: string): string {
  return value.replace(/([\\`*_[\]{}()#+\-.!|>])/g, '\\$1');
}

function getSetupValue(value: string | null, fallback: string): string {
  return value?.trim() ? value : fallback;
}

function getResolvedProfileParameters(
  parameters: readonly EditableManualParameterValue[],
  parameterDefaults: ReadonlyMap<string, string | null> | null | undefined,
): ResolvedProfileParameter[] {
  return parameters.flatMap(parameter => {
    const draftValue = parameter.value?.trim() ? parameter.value : null;
    const defaultValue = parameterDefaults?.get(getManualParameterIdentityKey(parameter));
    const resolvedValue = draftValue ?? (defaultValue?.trim() ? defaultValue : null);
    if (resolvedValue === null || resolvedValue.trim().length === 0) return [];

    return [{ ...parameter, resolvedValue }];
  });
}

/** Builds a copy-safe Markdown view model from the current editable parameter draft. */
export function createParameterProfileDocument(
  source: ParameterProfileSource,
): ParameterProfileDocument {
  const text = PROFILE_TEXT[source.language];
  const resolvedParameters = getResolvedProfileParameters(
    source.parameters,
    source.parameterDefaults,
  );
  const summary = summarizePhysicalConditions(resolvedParameters, source.language);
  const setupLines = [
    `- **${text.alloyFamily}:** ${toMarkdownInlineCode(getSetupValue(source.alloyType, text.unspecified))}`,
  ];
  const categorySections = summary.sections.map(section =>
    `## ${section.title}\n\n${section.lines.map(line => `- **${escapeMarkdownText(line.label)}:** ${toMarkdownInlineCode(line.value)}`).join('\n')}`,
  );
  const parameterContent = categorySections.length > 0
    ? categorySections.join('\n\n')
    : `_${text.empty}_`;

  return {
    configuredParameterCount: summary.summarizedParameterCount,
    markdown: [
      `# ${text.title}`,
      `> ${text.introduction}`,
      `## ${text.setup}`,
      setupLines.join('\n'),
      parameterContent,
    ].join('\n\n'),
    sectionCount: categorySections.length,
    totalParameterCount: source.parameters.length,
  };
}
