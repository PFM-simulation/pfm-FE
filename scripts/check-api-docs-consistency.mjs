import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * @typedef {{ key: string, line: number }} EndpointEntry
 * @typedef {Map<string, number[]>} EndpointGroups
 */

const HTTP_METHODS = new Set([
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
  'WS',
]);

const ENDPOINT_INDEX_PATH = resolve('docs/api/endpoints.md');
const API_SPECIFICATION_PATH = resolve('docs/api/specification.md');

/**
 * @param {string} value
 * @returns {string}
 */
function unwrapMarkdownCode(value) {
  const trimmed = value.trim();
  return trimmed.startsWith('`') && trimmed.endsWith('`')
    ? trimmed.slice(1, -1).trim()
    : trimmed;
}

/**
 * @param {string} rawPath
 * @returns {string}
 */
function normalizePath(rawPath) {
  let path = unwrapMarkdownCode(rawPath)
    .replace(/^<|>$/g, '')
    .trim();

  if (/^https?:\/\//i.test(path)) {
    path = new URL(path).pathname;
  }

  path = path
    .split(/[?#]/, 1)[0]
    .replace(/\/{2,}/g, '/')
    .replace(/\{\s*([^{}]+?)\s*\}/g, (_match, parameter) => `{${parameter.trim()}}`);

  if (!path.startsWith('/')) {
    throw new Error(`endpoint path must start with "/": ${rawPath}`);
  }

  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/**
 * @param {string} method
 * @param {string} path
 * @param {number} line
 * @returns {EndpointEntry}
 */
function createEntry(method, path, line) {
  const normalizedMethod = method.trim().toUpperCase();
  if (!HTTP_METHODS.has(normalizedMethod)) {
    throw new Error(`unsupported endpoint method at line ${line}: ${method}`);
  }

  const normalizedPath = normalizePath(path);
  return {
    key: `${normalizedMethod} ${normalizedPath}`,
    line,
  };
}

/**
 * @param {string} markdown
 * @returns {EndpointEntry[]}
 */
function parseEndpointIndex(markdown) {
  /** @type {EndpointEntry[]} */
  const entries = [];

  markdown.split(/\r?\n/).forEach((line, index) => {
    const cells = line.split('|').map(cell => cell.trim());
    if (cells.length < 4) return;

    const method = unwrapMarkdownCode(cells[1] ?? '').toUpperCase();
    if (!HTTP_METHODS.has(method)) return;

    entries.push(createEntry(method, cells[2] ?? '', index + 1));
  });

  return entries;
}

/**
 * @param {string} markdown
 * @returns {EndpointEntry[]}
 */
function parseApiSpecification(markdown) {
  /** @type {EndpointEntry[]} */
  const entries = [];
  const headingPattern = /^#{2,6}\s+`?(DELETE|GET|HEAD|OPTIONS|PATCH|POST|PUT|WS)\s+([^`\s]+)`?\s*$/i;

  markdown.split(/\r?\n/).forEach((line, index) => {
    const match = line.match(headingPattern);
    if (!match) return;

    entries.push(createEntry(match[1], match[2], index + 1));
  });

  return entries;
}

/**
 * @param {EndpointEntry[]} entries
 * @returns {EndpointGroups}
 */
function groupByKey(entries) {
  /** @type {EndpointGroups} */
  const grouped = new Map();
  for (const entry of entries) {
    const lines = grouped.get(entry.key) ?? [];
    lines.push(entry.line);
    grouped.set(entry.key, lines);
  }
  return grouped;
}

/**
 * @param {string} label
 * @param {EndpointGroups} grouped
 * @returns {string[]}
 */
function formatDuplicates(label, grouped) {
  return [...grouped.entries()]
    .filter(([, lines]) => lines.length > 1)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, lines]) => `${label}: duplicate ${key} at lines ${lines.join(', ')}`);
}

/**
 * @param {string} sourceLabel
 * @param {string} targetLabel
 * @param {EndpointGroups} source
 * @param {EndpointGroups} target
 * @returns {string[]}
 */
function formatMissing(sourceLabel, targetLabel, source, target) {
  return [...source.keys()]
    .filter(key => !target.has(key))
    .sort((left, right) => left.localeCompare(right))
    .map(key => `${targetLabel}: missing ${key} (present in ${sourceLabel})`);
}

const endpointIndex = groupByKey(
  parseEndpointIndex(readFileSync(ENDPOINT_INDEX_PATH, 'utf8')),
);
const apiSpecification = groupByKey(
  parseApiSpecification(readFileSync(API_SPECIFICATION_PATH, 'utf8')),
);

const errors = [
  ...formatDuplicates('docs/api/endpoints.md', endpointIndex),
  ...formatDuplicates('docs/api/specification.md', apiSpecification),
  ...formatMissing(
    'docs/api/endpoints.md',
    'docs/api/specification.md',
    endpointIndex,
    apiSpecification,
  ),
  ...formatMissing(
    'docs/api/specification.md',
    'docs/api/endpoints.md',
    apiSpecification,
    endpointIndex,
  ),
];

if (endpointIndex.size === 0) {
  errors.push('docs/api/endpoints.md: no endpoint rows found');
}
if (apiSpecification.size === 0) {
  errors.push('docs/api/specification.md: no endpoint headings found');
}

if (errors.length > 0) {
  console.error('API documentation consistency check failed:');
  errors.forEach(error => console.error(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log('API documentation consistency check passed.');
  console.log(`- docs/api/endpoints.md: ${endpointIndex.size} unique endpoints`);
  console.log(`- docs/api/specification.md: ${apiSpecification.size} unique endpoints`);
}
