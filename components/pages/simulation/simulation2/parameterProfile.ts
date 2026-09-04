import type { EditableManualParameterValue } from './workflowTypes';
import {
  createParameterCategoryDictionary,
  getParameterFriendlyName,
  groupCategorizedParametersByName,
} from './parameterCategories';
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
    empty: 'No configured parameter values are available yet.',
    inputTemplate: 'Input template',
    introduction: 'Live summary of the current parameter draft. Blank draft values use the selected template defaults.',
    setup: 'Setup',
    thermodynamicDatabase: 'Thermodynamic database',
    title: 'Simulation Conditions',
    unspecified: 'Not specified',
  },
  ko: {
    alloyFamily: '합금 계열',
    empty: '아직 설정된 파라미터 값이 없습니다.',
    inputTemplate: '입력 템플릿',
    introduction: '현재 파라미터 초안을 한눈에 볼 수 있도록 정리한 실시간 요약입니다. 비어 있는 초안 값은 선택한 템플릿 기본값을 사용합니다.',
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

function formatParameterGroup(parameters: readonly ResolvedProfileParameter[]): string {
  const firstParameter = parameters[0];
  if (!firstParameter) return '';

  const label = escapeMarkdownText(getParameterFriendlyName(firstParameter));
  if (parameters.length === 1) {
    return `- **${label}** (${toMarkdownInlineCode(firstParameter.inputName)}): ${toMarkdownInlineCode(firstParameter.resolvedValue)}`;
  }

  const values = parameters.map(parameter => toMarkdownInlineCode(
    `${parameter.inputName} = ${parameter.resolvedValue}`,
  ));
  return `- **${label}:** ${values.join('; ')}`;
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
  const categoryGroups = Array.from(
    createParameterCategoryDictionary(resolvedParameters).values(),
  ).filter(category => category.parameters.length > 0);
  const setupLines = [
    `- **${text.inputTemplate}:** ${toMarkdownInlineCode(getSetupValue(source.inputTemplate, text.unspecified))}`,
    `- **${text.alloyFamily}:** ${toMarkdownInlineCode(getSetupValue(source.alloyType, text.unspecified))}`,
    `- **${text.thermodynamicDatabase}:** ${toMarkdownInlineCode(getSetupValue(source.thermodynamicDatabase, text.unspecified))}`,
  ];
  const categorySections = categoryGroups.map(category => {
    const categoryLabel = category.label[source.language];
    const parameterLines = groupCategorizedParametersByName(category.parameters)
      .map(group => formatParameterGroup(group.parameters.map(item => item.parameter)))
      .filter(Boolean);

    return `## ${categoryLabel}\n\n${parameterLines.join('\n')}`;
  });
  const parameterContent = categorySections.length > 0
    ? categorySections.join('\n\n')
    : `_${text.empty}_`;

  return {
    configuredParameterCount: resolvedParameters.length,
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
