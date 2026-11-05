import type {
  VtkRectilinearPointCloud,
  VtkScalarArrayView,
} from './vtkRectilinearPointCloud';
import { buildInterfaceOverlayModel, parseInterfaceOverlay, type InterfaceOverlaySpec } from './vtkInterfaceOverlay';

export const CUSTOM_FIELD_SELECTION_PREFIX = 'custom-field:';

type Token =
  | { type: 'function'; name: 'sqrt' | 'abs' | 'log' | 'exp' }
  | { type: 'number'; value: number; raw: string }
  | { type: 'field'; raw: string; fieldName: string }
  | { type: 'operator'; value: '+' | '-' | '*' | '/' }
  | { type: 'leftParen' }
  | { type: 'rightParen' };

export type ExpressionNode =
  | { type: 'function'; name: 'sqrt' | 'abs' | 'log' | 'exp'; value: ExpressionNode }
  | { type: 'number'; value: number }
  | { type: 'field'; fieldName: string }
  | { type: 'unary'; operator: '+' | '-'; value: ExpressionNode }
  | { type: 'binary'; operator: '+' | '-' | '*' | '/'; left: ExpressionNode; right: ExpressionNode };

export interface VtkCustomFieldSpec {
  interfaceOverlay?: InterfaceOverlaySpec;
  expression: string;
  encodedFieldName: string;
  displayName: string;
  scalarName: string;
  referencedFields: string[];
  ast: ExpressionNode;
}

export interface VtkCustomFieldParseSuccess {
  ok: true;
  spec: VtkCustomFieldSpec;
}

export interface VtkCustomFieldParseFailure {
  ok: false;
  error: string;
  invalidFields?: string[];
}

export type VtkCustomFieldParseResult =
  | VtkCustomFieldParseSuccess
  | VtkCustomFieldParseFailure;

type TokenizeExpressionResult =
  | { ok: true; tokens: Token[] }
  | VtkCustomFieldParseFailure;

function buildFieldLookup(availableFields: string[]): Map<string, string> {
  const lookup = new Map<string, string>();
  availableFields.forEach(field => {
    const trimmed = field.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase();
    if (!lookup.has(normalized)) lookup.set(normalized, trimmed);
  });
  return lookup;
}

function isIdentifierStart(character: string): boolean {
  return /[A-Za-z_]/.test(character);
}

function isIdentifierPart(character: string): boolean {
  return /[A-Za-z0-9_]/.test(character);
}

function tokenizeExpression(
  expression: string,
  availableFields: string[],
): TokenizeExpressionResult {
  const fieldLookup = buildFieldLookup(availableFields);
  const tokens: Token[] = [];
  const invalidFields = new Set<string>();
  let index = 0;

  while (index < expression.length) {
    const character = expression[index];
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }

    if ('+-*/()'.includes(character)) {
      if (character === '(') tokens.push({ type: 'leftParen' });
      else if (character === ')') tokens.push({ type: 'rightParen' });
      else tokens.push({ type: 'operator', value: character as '+' | '-' | '*' | '/' });
      index += 1;
      continue;
    }

    if (/\d|\./.test(character)) {
      const start = index;
      index += 1;
      while (index < expression.length && /[\d.]/.test(expression[index])) index += 1;
      if (index < expression.length && /[eE]/.test(expression[index])) {
        index += 1;
        if (/[+-]/.test(expression[index] ?? '')) index += 1;
        while (index < expression.length && /\d/.test(expression[index])) index += 1;
      }

      const raw = expression.slice(start, index);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        return { ok: false, error: `'${raw}' 숫자를 해석할 수 없습니다.` };
      }
      tokens.push({ type: 'number', value, raw });
      continue;
    }

    if (isIdentifierStart(character)) {
      const start = index;
      index += 1;
      while (index < expression.length && isIdentifierPart(expression[index])) index += 1;

      const raw = expression.slice(start, index);
      if (['sqrt', 'abs', 'log', 'exp'].includes(raw) && expression.slice(index).trimStart().startsWith('(')) {
        tokens.push({ type: 'function', name: raw as 'sqrt' | 'abs' | 'log' | 'exp' });
        continue;
      }
      const fieldName = fieldLookup.get(raw.toLowerCase());
      if (!fieldName) {
        invalidFields.add(raw);
        tokens.push({ type: 'field', raw, fieldName: raw });
        continue;
      }

      tokens.push({ type: 'field', raw, fieldName });
      continue;
    }

    return { ok: false, error: `'${character}' 문자는 수식에 사용할 수 없습니다.` };
  }

  if (invalidFields.size > 0) {
    const fields = Array.from(invalidFields);
    return {
      ok: false,
      invalidFields: fields,
      error: `선택 가능한 field만 수식에 사용할 수 있습니다: ${fields.join(', ')}`,
    };
  }

  return { ok: true, tokens: insertImplicitMultiplication(tokens) };
}

function canEndFactor(token: Token): boolean {
  return token.type === 'number' || token.type === 'field' || token.type === 'rightParen';
}

function canStartFactor(token: Token): boolean {
  return token.type === 'field' || token.type === 'leftParen' || token.type === 'function';
}

function insertImplicitMultiplication(tokens: Token[]): Token[] {
  const nextTokens: Token[] = [];

  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    if (previous && canEndFactor(previous) && canStartFactor(token)) {
      nextTokens.push({ type: 'operator', value: '*' });
    }
    nextTokens.push(token);
  });

  return nextTokens;
}

class ExpressionParser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): ExpressionNode | null {
    const expression = this.parseExpression();
    if (!expression || this.peek()) return null;
    return expression;
  }

  private peek(): Token | null {
    return this.tokens[this.index] ?? null;
  }

  private consume(): Token | null {
    const token = this.peek();
    if (token) this.index += 1;
    return token;
  }

  private parseExpression(): ExpressionNode | null {
    let left = this.parseTerm();
    if (!left) return null;

    while (true) {
      const token = this.peek();
      if (token?.type !== 'operator' || !['+', '-'].includes(token.value)) break;
      const operator = this.consume() as Extract<Token, { type: 'operator' }>;
      const right = this.parseTerm();
      if (!right) return null;
      left = { type: 'binary', operator: operator.value, left, right };
    }

    return left;
  }

  private parseTerm(): ExpressionNode | null {
    let left = this.parseUnary();
    if (!left) return null;

    while (true) {
      const token = this.peek();
      if (token?.type !== 'operator' || !['*', '/'].includes(token.value)) break;
      const operator = this.consume() as Extract<Token, { type: 'operator' }>;
      const right = this.parseUnary();
      if (!right) return null;
      left = { type: 'binary', operator: operator.value, left, right };
    }

    return left;
  }

  private parseUnary(): ExpressionNode | null {
    const token = this.peek();
    if (token?.type === 'operator' && (token.value === '+' || token.value === '-')) {
      this.consume();
      const value = this.parseUnary();
      return value ? { type: 'unary', operator: token.value, value } : null;
    }

    return this.parsePrimary();
  }

  private parsePrimary(): ExpressionNode | null {
    const token = this.consume();
    if (!token) return null;

    if (token.type === 'number') return { type: 'number', value: token.value };
    if (token.type === 'field') return { type: 'field', fieldName: token.fieldName };
    if (token.type === 'function') {
      if (this.consume()?.type !== 'leftParen') return null;
      const value = this.parseExpression();
      if (!value || this.consume()?.type !== 'rightParen') return null;
      return { type: 'function', name: token.name, value };
    }
    if (token.type === 'leftParen') {
      const expression = this.parseExpression();
      if (this.consume()?.type !== 'rightParen') return null;
      return expression;
    }

    return null;
  }
}

function collectReferencedFields(node: ExpressionNode, fields: string[] = []): string[] {
  if (node.type === 'field' && !fields.includes(node.fieldName)) {
    fields.push(node.fieldName);
  } else if (node.type === 'unary' || node.type === 'function') {
    collectReferencedFields(node.value, fields);
  } else if (node.type === 'binary') {
    collectReferencedFields(node.left, fields);
    collectReferencedFields(node.right, fields);
  }

  return fields;
}

export function encodeCustomFieldSelection(expression: string): string {
  return `${CUSTOM_FIELD_SELECTION_PREFIX}${encodeURIComponent(expression.trim())}`;
}

export function isCustomFieldSelection(fieldName: string | null | undefined): boolean {
  return typeof fieldName === 'string' && fieldName.startsWith(CUSTOM_FIELD_SELECTION_PREFIX);
}

export function getCustomFieldExpression(fieldName: string | null | undefined): string | null {
  if (!isCustomFieldSelection(fieldName)) return null;
  const encodedExpression = String(fieldName).slice(CUSTOM_FIELD_SELECTION_PREFIX.length);
  try {
    return decodeURIComponent(encodedExpression);
  } catch {
    return encodedExpression;
  }
}

export function parseCustomFieldExpression(
  expression: string,
  availableFields: string[],
): VtkCustomFieldParseResult {
  const trimmedExpression = expression.trim();
  if (trimmedExpression.length > 512) return { ok: false, error: '수식은 512자 이하로 입력하세요.' };
  if (/^interface\s*\(/i.test(trimmedExpression)) {
    const overlay = parseInterfaceOverlay(trimmedExpression, availableFields);
    if (!overlay) return { ok: false, error: 'Select iP1 or iPH1 with rP2 and a threshold between 0 and 0.5.' };
    return { ok: true, spec: { expression: trimmedExpression,
      encodedFieldName: encodeCustomFieldSelection(trimmedExpression),
      displayName: `${overlay.baseField} + rP2 interfaces`, scalarName: overlay.baseField,
      referencedFields: [overlay.baseField, overlay.interfaceField],
      ast: { type: 'field', fieldName: overlay.baseField }, interfaceOverlay: overlay,
    } };
  }
  if (!trimmedExpression) {
    return { ok: false, error: '사용자 지정 field 수식을 입력하세요.' };
  }

  const tokenResult = tokenizeExpression(trimmedExpression, availableFields);
  if (tokenResult.ok === false) return tokenResult;
  if (tokenResult.tokens.length === 0) {
    return { ok: false, error: '사용자 지정 field 수식을 입력하세요.' };
  }

  const ast = new ExpressionParser(tokenResult.tokens).parse();
  if (!ast) {
    return { ok: false, error: '수식 구문이 올바르지 않습니다.' };
  }

  const referencedFields = collectReferencedFields(ast);
  if (referencedFields.length === 0) {
    return { ok: false, error: '수식에는 field가 하나 이상 포함되어야 합니다.' };
  }

  return {
    ok: true,
    spec: {
      expression: trimmedExpression,
      encodedFieldName: encodeCustomFieldSelection(trimmedExpression),
      displayName: `Custom: ${trimmedExpression}`,
      scalarName: `custom(${trimmedExpression})`,
      referencedFields,
      ast,
    },
  };
}

export function parseCustomFieldSelection(
  fieldName: string | null | undefined,
  availableFields: string[],
): VtkCustomFieldParseResult | null {
  const expression = getCustomFieldExpression(fieldName);
  return expression === null ? null : parseCustomFieldExpression(expression, availableFields);
}

function getScalarArrayByName(
  model: VtkRectilinearPointCloud,
  fieldName: string,
): VtkScalarArrayView | null {
  const normalizedFieldName = fieldName.toLowerCase();
  return model.scalarArrays.find(array => array.name.toLowerCase() === normalizedFieldName) ?? null;
}

function evaluateExpressionNode(
  node: ExpressionNode,
  valuesByField: Map<string, Float32Array>,
  pointIndex: number,
): number {
  if (node.type === 'number') return node.value;
  if (node.type === 'field') {
    return valuesByField.get(node.fieldName)?.[pointIndex] ?? Number.NaN;
  }
  if (node.type === 'unary') {
    const value = evaluateExpressionNode(node.value, valuesByField, pointIndex);
    return node.operator === '-' ? -value : value;
  }
  if (node.type === 'function') {
    return Math[node.name](evaluateExpressionNode(node.value, valuesByField, pointIndex));
  }

  const left = evaluateExpressionNode(node.left, valuesByField, pointIndex);
  const right = evaluateExpressionNode(node.right, valuesByField, pointIndex);
  if (node.operator === '+') return left + right;
  if (node.operator === '-') return left - right;
  if (node.operator === '*') return left * right;
  return left / right;
}

function updateRange(range: [number, number] | null, value: number): [number, number] {
  if (!range) return [value, value];
  return [Math.min(range[0], value), Math.max(range[1], value)];
}

function ensureCompatibleModel(
  baseModel: VtkRectilinearPointCloud,
  candidateModel: VtkRectilinearPointCloud,
  fieldName: string,
) {
  if (baseModel.pointCount !== candidateModel.pointCount) {
    throw new Error(`${fieldName} field의 point 개수가 현재 field와 달라 수식을 적용할 수 없습니다.`);
  }

  for (let index = 0; index < baseModel.gridIndices.length; index += 1) {
    if (baseModel.gridIndices[index] !== candidateModel.gridIndices[index]) {
      throw new Error(`${fieldName} field의 grid가 현재 field와 달라 수식을 적용할 수 없습니다.`);
    }
  }
}

function collectScalarArrays(
  baseModel: VtkRectilinearPointCloud,
  supplementalModels: VtkRectilinearPointCloud[],
  referencedFields: string[],
): Map<string, VtkScalarArrayView> {
  const scalarArrays = new Map<string, VtkScalarArrayView>();
  const candidateModels = [baseModel, ...supplementalModels];

  referencedFields.forEach(fieldName => {
    for (const model of candidateModels) {
      if (model !== baseModel) ensureCompatibleModel(baseModel, model, fieldName);
      const scalarArray = getScalarArrayByName(model, fieldName);
      if (scalarArray) {
        scalarArrays.set(fieldName, scalarArray);
        return;
      }
    }

    throw new Error(`${fieldName} field 데이터를 찾을 수 없어 사용자 지정 field를 계산할 수 없습니다.`);
  });

  return scalarArrays;
}

export function buildCustomFieldPointCloud(
  baseModel: VtkRectilinearPointCloud,
  supplementalModels: VtkRectilinearPointCloud[],
  spec: VtkCustomFieldSpec,
): VtkRectilinearPointCloud {
  if (spec.interfaceOverlay) {
    const mask = supplementalModels.find(model => model.scalarName === spec.interfaceOverlay?.interfaceField);
    if (!mask) throw new Error('Load rP2 at the selected timestep to show interfaces.');
    return buildInterfaceOverlayModel(baseModel, mask, spec.interfaceOverlay);
  }
  const scalarArrayByField = collectScalarArrays(baseModel, supplementalModels, spec.referencedFields);
  const valuesByField = new Map<string, Float32Array>();

  spec.referencedFields.forEach(fieldName => {
    valuesByField.set(fieldName, scalarArrayByField.get(fieldName)?.values ?? new Float32Array());
  });

  const customValues = new Float32Array(baseModel.pointCount);
  let scalarRange: [number, number] | null = null;

  for (let pointIndex = 0; pointIndex < baseModel.pointCount; pointIndex += 1) {
    const value = evaluateExpressionNode(spec.ast, valuesByField, pointIndex);
    customValues[pointIndex] = value;
    if (Number.isFinite(value)) {
      scalarRange = updateRange(scalarRange, value);
    }
  }

  const scalarArraysByName = new Map<string, VtkScalarArrayView>();
  baseModel.scalarArrays.forEach(array => scalarArraysByName.set(array.name, array));
  scalarArrayByField.forEach(array => scalarArraysByName.set(array.name, array));

  const customScalarArray: VtkScalarArrayView = {
    name: spec.scalarName,
    values: customValues,
    range: scalarRange,
  };
  scalarArraysByName.set(spec.scalarName, customScalarArray);

  return {
    ...baseModel,
    scalars: customValues,
    scalarName: spec.scalarName,
    scalarRange,
    scalarArrays: Array.from(scalarArraysByName.values()),
  };
}
