import { getParameterFriendlyName } from '@/components/pages/simulation/simulation2/parameterCategories';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_[\]{}()#+.!|>\-])/g, '\\$1');
}

/** Keep runtime literals as text, including exponent notation and Markdown metacharacters. */
function formatLiteral(value: unknown): string {
  if (value === null || value === undefined) return '_Not specified_';
  if (value === '') return '_Empty value_';
  const text = String(value).replace(/\r\n|\r|\n/g, ' ');
  const fence = '`'.repeat(Math.max(1, ...(text.match(/`+/g) ?? []).map(run => run.length + 1)));
  return `${fence} ${text} ${fence}`;
}

function formatLabel(key: string): string {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return escapeMarkdown(words.charAt(0).toUpperCase() + words.slice(1));
}

/** Project saved snapshots to a read-only document; never infer defaults or synthesize solver input. */
export function createAdminParameterProfileMarkdown(value: unknown): string {
  const lines: string[] = [];
  const append = (label: string, entry: unknown, depth: number): void => {
    const indent = '  '.repeat(depth);
    if (Array.isArray(entry)) {
      if (!entry.length) {
        lines.push(`${indent}- **${label}:** _No entries_`);
        return;
      }
      lines.push(`${indent}- **${label}**`);
      entry.forEach((item, index) => {
        if (isRecord(item) && typeof item.inputName === 'string' && 'value' in item) {
          const name = getParameterFriendlyName({
            inputName: item.inputName,
            actualInputName: typeof item.actualInputName === 'string' ? item.actualInputName : null,
            parameterLabel: typeof item.parameterLabel === 'string' ? item.parameterLabel : null,
          });
          append(`${escapeMarkdown(name)} (${formatLiteral(item.inputName)})`, item.value, depth + 1);
        } else {
          append(`Item ${index + 1}`, item, depth + 1);
        }
      });
      return;
    }
    if (isRecord(entry)) {
      // These are transport/migration markers, not simulation conditions.
      const entries = Object.entries(entry).filter(([key]) => key !== 'contract' && !key.startsWith('_'));
      if (!entries.length) {
        lines.push(`${indent}- **${label}:** _No saved values_`);
        return;
      }
      lines.push(`${indent}- **${label}**`);
      entries.forEach(([key, child]) => append(formatLabel(key), child, depth + 1));
      return;
    }
    lines.push(`${indent}- **${label}:** ${formatLiteral(entry)}`);
  };

  if (value === null || value === undefined || (isRecord(value) && !Object.keys(value).length)) {
    return 'No saved values are available.';
  }
  if (isRecord(value)) {
    Object.entries(value)
      .filter(([key]) => key !== 'contract' && !key.startsWith('_'))
      .forEach(([key, entry]) => append(formatLabel(key), entry, 0));
  } else {
    append('Values', value, 0);
  }
  return lines.join('\n') || 'No saved values are available.';
}
