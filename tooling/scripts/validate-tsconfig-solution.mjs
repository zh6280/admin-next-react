#!/usr/bin/env node
// Validate that every workspace TypeScript project is included in the root solution.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const solutionPath = path.join(repoRoot, 'tsconfig.solution.json');
const ignoredDirectories = new Set(['node_modules', 'dist', 'dist-ssr', 'output', '.output']);

function walk(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(entryPath));
    else if (/^tsconfig(?:\.[^/]+)?\.json$/.test(entry.name)) files.push(entryPath);
  }
  return files;
}

function readJson(filePath) {
  try {
    const source = fs.readFileSync(filePath, 'utf8');
    const withoutComments = source.replaceAll(/^\s*\/\/.*$/gm, '');
    return JSON.parse(withoutComments);
  } catch (error) {
    throw new Error(`${path.relative(repoRoot, filePath)}: ${error.message}`, { cause: error });
  }
}

function relativeProjectPath(filePath) {
  return path.relative(repoRoot, filePath).replaceAll(path.sep, '/');
}

function resolveReference(baseFilePath, referencePath) {
  const resolved = path.resolve(path.dirname(baseFilePath), referencePath);
  return path.extname(resolved) === '' ? `${resolved}.json` : resolved;
}

function collectReferencedProjects(startFiles) {
  const visited = new Set();
  const queue = [...startFiles];

  while (queue.length > 0) {
    const filePath = queue.pop();
    if (visited.has(filePath)) continue;
    visited.add(filePath);

    const project = readJson(filePath);
    for (const reference of project.references ?? []) {
      if (!reference || typeof reference.path !== 'string') {
        throw new Error(`${relativeProjectPath(filePath)} contains an invalid project reference.`);
      }
      const target = resolveReference(filePath, reference.path);
      if (fs.existsSync(target)) queue.push(target);
    }
  }

  return visited;
}

function main() {
  const solution = readJson(solutionPath);
  const references = solution.references ?? [];
  const referencePaths = references.map(({ path: reference }) => {
    if (typeof reference !== 'string')
      throw new Error('tsconfig.solution.json contains an invalid reference.');
    return resolveReference(solutionPath, reference);
  });

  const discovered = walk(repoRoot)
    .filter((filePath) => filePath !== solutionPath)
    .filter((filePath) => !filePath.endsWith(`${path.sep}tsconfig.solution.json`));

  const discoveredSet = new Set(discovered.map((filePath) => path.resolve(filePath)));
  const referencedSet = collectReferencedProjects(referencePaths);
  const missing = discovered.filter((filePath) => !referencedSet.has(path.resolve(filePath)));
  const stale = referencePaths.filter((filePath) => !discoveredSet.has(path.resolve(filePath)));

  if (missing.length || stale.length) {
    if (missing.length) {
      console.error('TypeScript projects missing from tsconfig.solution.json:');
      for (const filePath of missing) console.error(`  - ${relativeProjectPath(filePath)}`);
    }
    if (stale.length) {
      console.error('tsconfig.solution.json references missing projects:');
      for (const filePath of stale) console.error(`  - ${relativeProjectPath(filePath)}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`Validated ${references.length} TypeScript solution reference(s).`);
}

main();
