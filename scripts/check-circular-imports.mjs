import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const sourceRoots = ['app', 'components', 'hooks', 'lib', 'api', 'scripts'];
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const ignoredPathParts = new Set(['node_modules', '.next', 'dist', 'coverage']);

/**
 * @param {string} filePath
 */
function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

/**
 * @param {string} filePath
 */
function toRelative(filePath) {
  return toPosix(path.relative(root, filePath));
}

/**
 * @param {string} filePath
 */
function isSourceFile(filePath) {
  return sourceExtensions.includes(path.extname(filePath));
}

/**
 * @param {string} filePath
 */
function shouldIgnore(filePath) {
  const parts = path.relative(root, filePath).split(path.sep);
  return parts.some((part) => ignoredPathParts.has(part));
}

/**
 * @param {string} dirPath
 * @param {string[]} files
 */
function walkFiles(dirPath, files) {
  if (!existsSync(dirPath)) {
    return;
  }

  for (const entry of readdirSync(dirPath)) {
    const entryPath = path.join(dirPath, entry);

    if (shouldIgnore(entryPath)) {
      continue;
    }

    const stat = statSync(entryPath);

    if (stat.isDirectory()) {
      walkFiles(entryPath, files);
    } else if (stat.isFile() && isSourceFile(entryPath)) {
      files.push(path.resolve(entryPath));
    }
  }
}

/**
 * @param {string} filePath
 * @returns {ts.ScriptKind}
 */
function getScriptKind(filePath) {
  switch (path.extname(filePath)) {
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.jsx':
      return ts.ScriptKind.JSX;
    case '.js':
    case '.mjs':
    case '.cjs':
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

/**
 * @param {string} candidatePath
 */
function resolveCandidate(candidatePath) {
  const ext = path.extname(candidatePath);

  if (ext) {
    if (sourceExtensions.includes(ext) && existsSync(candidatePath)) {
      return path.resolve(candidatePath);
    }

    return null;
  }

  for (const extension of sourceExtensions) {
    const filePath = `${candidatePath}${extension}`;
    if (existsSync(filePath)) {
      return path.resolve(filePath);
    }
  }

  for (const extension of sourceExtensions) {
    const indexPath = path.join(candidatePath, `index${extension}`);
    if (existsSync(indexPath)) {
      return path.resolve(indexPath);
    }
  }

  return null;
}

/**
 * @param {string} fromFile
 * @param {string} specifier
 */
function resolveModuleSpecifier(fromFile, specifier) {
  if (specifier.startsWith('@/')) {
    return resolveCandidate(path.join(root, specifier.slice(2)));
  }

  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return resolveCandidate(path.resolve(path.dirname(fromFile), specifier));
  }

  return null;
}

/**
 * @param {string} filePath
 * @returns {string[]}
 */
function collectModuleSpecifiers(filePath) {
  const content = readFileSync(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    getScriptKind(filePath),
  );
  /** @type {string[]} */
  const specifiers = [];

  /**
   * @param {ts.Node | undefined} node
   */
  function addModuleSpecifier(node) {
    if (node && ts.isStringLiteralLike(node)) {
      specifiers.push(node.text);
    }
  }

  /**
   * @param {ts.Node} node
   */
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addModuleSpecifier(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addModuleSpecifier(node.moduleReference.expression);
    } else if (ts.isCallExpression(node)) {
      const expression = node.expression;
      const [firstArg] = node.arguments;

      if (
        (expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(expression) && expression.text === 'require')) &&
        firstArg
      ) {
        addModuleSpecifier(firstArg);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specifiers;
}

/**
 * @param {string[]} files
 */
function buildGraph(files) {
  const fileSet = new Set(files);
  /** @type {Map<string, string[]>} */
  const graph = new Map();
  let internalEdgeCount = 0;

  for (const file of files) {
    const dependencies = [];

    for (const specifier of collectModuleSpecifiers(file)) {
      const dependency = resolveModuleSpecifier(file, specifier);

      if (dependency && fileSet.has(dependency)) {
        dependencies.push(dependency);
        internalEdgeCount += 1;
      }
    }

    graph.set(file, dependencies);
  }

  return { graph, internalEdgeCount };
}

/**
 * @param {Map<string, string[]>} graph
 * @returns {string[][]}
 */
function findCycles(graph) {
  /** @type {Map<string, 'visiting' | 'visited'>} */
  const state = new Map();
  /** @type {string[]} */
  const stack = [];
  /** @type {Map<string, number>} */
  const stackIndex = new Map();
  /** @type {string[][]} */
  const cycles = [];
  const seenCycles = new Set();

  /**
   * @param {number} startIndex
   * @param {string} closingNode
   */
  function recordCycle(startIndex, closingNode) {
    const cycle = stack.slice(startIndex).concat(closingNode);
    const relativeCycle = cycle.map(toRelative);
    const key = relativeCycle.join(' -> ');

    if (!seenCycles.has(key)) {
      seenCycles.add(key);
      cycles.push(relativeCycle);
    }
  }

  /**
   * @param {string} file
   */
  function visit(file) {
    state.set(file, 'visiting');
    stackIndex.set(file, stack.length);
    stack.push(file);

    for (const dependency of graph.get(file) ?? []) {
      const dependencyState = state.get(dependency);

      if (dependencyState === 'visiting') {
        const dependencyIndex = stackIndex.get(dependency);
        if (dependencyIndex !== undefined) {
          recordCycle(dependencyIndex, dependency);
        }
      } else if (!dependencyState) {
        visit(dependency);
      }
    }

    stack.pop();
    stackIndex.delete(file);
    state.set(file, 'visited');
  }

  for (const file of graph.keys()) {
    if (!state.has(file)) {
      visit(file);
    }
  }

  return cycles;
}

/** @type {string[]} */
const files = [];
for (const sourceRoot of sourceRoots) {
  walkFiles(path.join(root, sourceRoot), files);
}

const sortedFiles = files.sort((a, b) => toRelative(a).localeCompare(toRelative(b)));
const { graph, internalEdgeCount } = buildGraph(sortedFiles);
const cycles = findCycles(graph);

if (cycles.length > 0) {
  console.error('Circular import check failed:');
  cycles.forEach((cycle, index) => {
    console.error(`${index + 1}. ${cycle.join(' -> ')}`);
  });
  console.error(
    `Checked ${sortedFiles.length} source files and ${internalEdgeCount} internal dependency edges.`,
  );
  process.exit(1);
}

console.log(
  `Circular import check passed. Checked ${sortedFiles.length} source files and ${internalEdgeCount} internal dependency edges.`,
);
