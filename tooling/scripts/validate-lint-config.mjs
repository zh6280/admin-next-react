#!/usr/bin/env node
// ============================================================================
// lint:config
//
// 校验根 vite.config.ts 的 fmt / lint 配置是否与当前 Vite+ 内置的
// Oxlint / Oxfmt schema 对齐。
//
// 背景：
//   Oxlint 对未知规则/插件是静默忽略的。升级 vite-plus 后，如果规则被重命名
//   或移除，`vp check` 可能仍然通过，但对应的检查已经悄悄失效。
//   本脚本在不运行 lint 的情况下，直接读取当前工具链的 configuration_schema.json，
//   对比显式写出的规则名、规则 options、linter options/settings、插件名和 fmt 字段，
//   尽早暴露这类问题。
//
// 用法：
//   pnpm lint:config
//
// 退出码：
//   0 = 通过
//   1 = 发现未知字段/规则、非法 options，或配置加载失败
// ============================================================================

import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { loadConfigFromFile } from 'vite-plus';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const configPath = nodePath.join(repoRoot, 'vite.config.ts');
const require = createRequire(import.meta.url);

// ----------------------------------------------------------------------------
// Schema 定位
//
// 优先按 Vite+ 自己的依赖解析（保证校验的是 Vite+ 实际使用的版本）；
// 解析失败时再回退到根依赖与 pnpm store，兼容不同的 node_modules 布局。
// ----------------------------------------------------------------------------
function readPackage(packageJsonPath) {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const schemaPath = nodePath.join(nodePath.dirname(packageJsonPath), 'configuration_schema.json');

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Missing configuration_schema.json next to ${packageJsonPath}`);
  }

  return {
    version: packageJson.version,
    schema: JSON.parse(fs.readFileSync(schemaPath, 'utf8')),
  };
}

function findInPnpmStore(pkgName) {
  const storeDir = nodePath.join(repoRoot, 'node_modules', '.pnpm');
  if (!fs.existsSync(storeDir)) return null;

  const entries = fs
    .readdirSync(storeDir)
    .filter((entry) => entry.startsWith(`${pkgName}@`))
    .toSorted();

  for (const entry of entries.toReversed()) {
    const packageJsonPath = nodePath.join(storeDir, entry, 'node_modules', pkgName, 'package.json');
    if (fs.existsSync(packageJsonPath)) return readPackage(packageJsonPath);
  }

  return null;
}

function resolvePackage(pkgName) {
  const requireBases = [];

  // 1) Vite+ 的依赖树：校验 Vite+ 实际使用的 Oxlint / Oxfmt 版本。
  try {
    requireBases.push(createRequire(require.resolve('vite-plus/package.json')));
  } catch {
    // vite-plus 不在当前解析路径时，继续尝试根依赖。
  }

  // 2) 根依赖：适用于把 oxlint / oxfmt 显式装到根上的场景。
  requireBases.push(require);

  for (const baseRequire of requireBases) {
    try {
      return readPackage(baseRequire.resolve(`${pkgName}/package.json`));
    } catch {
      // 继续尝试下一个解析基址。
    }
  }

  // 3) pnpm store：兼容 Vite+ 未来改变依赖布局的情况。
  const fromStore = findInPnpmStore(pkgName);
  if (fromStore) return fromStore;

  throw new Error(`Cannot locate ${pkgName}/configuration_schema.json. Run "vp install" first.`);
}

// ----------------------------------------------------------------------------
// 配置校验
// ----------------------------------------------------------------------------
const configErrors = [];

function fail(scope, message) {
  configErrors.push(`${scope}: ${message}`);
}

function checkKeys(value, allowedKeys, scope) {
  for (const key of Object.keys(value ?? {})) {
    if (!allowedKeys.has(key)) {
      fail(scope, `unknown field "${key}"`);
    }
  }
}

function checkStringValues(values, allowedValues, scope) {
  if (values === undefined) return;

  if (!Array.isArray(values)) {
    fail(scope, 'must be an array');
    return;
  }

  for (const value of values) {
    if (typeof value !== 'string' || !allowedValues.has(value)) {
      fail(scope, `unknown value ${JSON.stringify(value)}`);
    }
  }
}

// ----------------------------------------------------------------------------
// Rule options validation
//
// Oxlint 对未知规则名会静默忽略，对不匹配的 options 也可能不报错。
// 这里按 configuration_schema.json 的 DummyRuleMap 校验每个规则的完整配置
// （严重级别 + options），覆盖 anyOf / oneOf / $ref / type / properties /
// items 等 Oxlint schema 实际使用的 JSON Schema 子集；未识别的关键字按
// “不约束”处理，避免脚本因 schema 内部细节而误报。
// ----------------------------------------------------------------------------
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matchesType(value, type) {
  switch (type) {
    case 'null':
      return value === null;
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isPlainObject(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    default:
      return true;
  }
}

function deepEqual(left, right) {
  if (left === right) return true;
  if (typeof left !== typeof right || left === null || right === null) return false;

  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => deepEqual(item, right[index]))
    );
  }

  if (typeof left !== 'object') return false;

  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.hasOwn(right, key) && deepEqual(left[key], right[key]))
  );
}

function resolveRef(ref, rootSchema) {
  if (!ref.startsWith('#/')) return null;

  return ref
    .slice(2)
    .split('/')
    .reduce((node, token) => node?.[token.replaceAll('~1', '/').replaceAll('~0', '~')], rootSchema);
}

function createRegExp(pattern) {
  try {
    return new RegExp(pattern, 'u');
  } catch {
    try {
      return new RegExp(pattern);
    } catch {
      return null;
    }
  }
}

// 收集 allOf / anyOf / oneOf 分支中声明的属性名。
// 用于避免顶层 additionalProperties: false 把分支里合法的属性误判为额外字段。
function collectDeclaredProperties(schema, rootSchema, depth = 0, visited = new Set()) {
  if (depth > 32 || !isPlainObject(schema) || visited.has(schema)) return new Set();
  visited.add(schema);

  if (schema.$ref) {
    const resolved = resolveRef(schema.$ref, rootSchema);
    return resolved === undefined
      ? new Set()
      : collectDeclaredProperties(resolved, rootSchema, depth + 1, visited);
  }

  const names = new Set(isPlainObject(schema.properties) ? Object.keys(schema.properties) : []);

  for (const keyword of ['allOf', 'anyOf', 'oneOf']) {
    if (!Array.isArray(schema[keyword])) continue;
    for (const branch of schema[keyword]) {
      for (const name of collectDeclaredProperties(branch, rootSchema, depth + 1, visited)) {
        names.add(name);
      }
    }
  }

  return names;
}

function validateSchema(value, schema, path, rootSchema, depth = 0) {
  const location = path || 'value';
  if (depth > 64) return [`${location} exceeds the supported schema depth`];
  if (schema === true || schema === undefined) return [];
  if (schema === false) return [`${location} is not allowed`];
  if (!isPlainObject(schema)) return [];

  if (schema.$ref) {
    const resolved = resolveRef(schema.$ref, rootSchema);
    return resolved === undefined
      ? [`${location} references unknown schema ${schema.$ref}`]
      : validateSchema(value, resolved, path, rootSchema, depth + 1);
  }

  const errors = [];

  if (Array.isArray(schema.allOf)) {
    for (const subSchema of schema.allOf) {
      errors.push(...validateSchema(value, subSchema, path, rootSchema, depth + 1));
    }
  }

  // anyOf：至少一个分支通过；oneOf：必须恰好一个分支通过。
  for (const keyword of ['anyOf', 'oneOf']) {
    const branches = schema[keyword];
    if (!Array.isArray(branches) || branches.length === 0) continue;

    const branchErrors = branches.map((branch) =>
      validateSchema(value, branch, path, rootSchema, depth + 1),
    );
    const validBranchCount = branchErrors.filter((branch) => branch.length === 0).length;

    if (validBranchCount === 0) {
      const closest = branchErrors.reduce((best, branch) =>
        branch.length < best.length ? branch : best,
      );
      const detail = closest.length > 0 ? `: ${closest.join('; ')}` : '';
      errors.push(`${location} does not match any allowed shape${detail}`);
    } else if (keyword === 'oneOf' && validBranchCount > 1) {
      errors.push(`${location} matches more than one allowed shape`);
    }
  }

  if (schema.not && validateSchema(value, schema.not, path, rootSchema, depth + 1).length === 0) {
    errors.push(`${location} matches a forbidden shape`);
  }

  if (schema.if) {
    const conditionErrors = validateSchema(value, schema.if, path, rootSchema, depth + 1);
    const branch = conditionErrors.length === 0 ? schema.then : schema.else;
    if (branch !== undefined) {
      errors.push(...validateSchema(value, branch, path, rootSchema, depth + 1));
    }
  }

  if (schema.type !== undefined) {
    const expectedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!expectedTypes.some((type) => matchesType(value, type))) {
      errors.push(`${location} must be ${expectedTypes.join(' | ')}`);
      return errors;
    }
  }

  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => deepEqual(value, candidate))) {
    errors.push(
      `${location} must be one of ${schema.enum.map((item) => JSON.stringify(item)).join(', ')}`,
    );
  }
  if (Object.hasOwn(schema, 'const') && !deepEqual(value, schema.const)) {
    errors.push(`${location} must be ${JSON.stringify(schema.const)}`);
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${location} must be at least ${schema.minLength} characters`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${location} must be at most ${schema.maxLength} characters`);
    }
    if (schema.pattern !== undefined) {
      const regex = createRegExp(schema.pattern);
      if (regex && !regex.test(value)) {
        errors.push(`${location} must match ${schema.pattern}`);
      }
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${location} must be >= ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${location} must be <= ${schema.maximum}`);
    }
    if (typeof schema.exclusiveMinimum === 'number' && value <= schema.exclusiveMinimum) {
      errors.push(`${location} must be > ${schema.exclusiveMinimum}`);
    }
    if (typeof schema.exclusiveMaximum === 'number' && value >= schema.exclusiveMaximum) {
      errors.push(`${location} must be < ${schema.exclusiveMaximum}`);
    }
    if (
      schema.multipleOf !== undefined &&
      schema.multipleOf > 0 &&
      value % schema.multipleOf !== 0
    ) {
      errors.push(`${location} must be a multiple of ${schema.multipleOf}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${location} must contain at least ${schema.minItems} items`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${location} must contain at most ${schema.maxItems} items`);
    }

    if (schema.uniqueItems === true) {
      const seen = new Set();
      for (const item of value) {
        const key = JSON.stringify(item);
        if (seen.has(key)) {
          errors.push(`${location} must not contain duplicate items`);
          break;
        }
        seen.add(key);
      }
    }

    if (Array.isArray(schema.items)) {
      const tupleSchemas = schema.items;
      for (let index = 0; index < Math.min(value.length, tupleSchemas.length); index += 1) {
        errors.push(
          ...validateSchema(
            value[index],
            tupleSchemas[index],
            `${location}[${index}]`,
            rootSchema,
            depth + 1,
          ),
        );
      }

      if (value.length > tupleSchemas.length) {
        if (schema.additionalItems === false) {
          errors.push(`${location} must contain at most ${tupleSchemas.length} items`);
        } else if (schema.additionalItems === true || isPlainObject(schema.additionalItems)) {
          for (let index = tupleSchemas.length; index < value.length; index += 1) {
            errors.push(
              ...validateSchema(
                value[index],
                schema.additionalItems,
                `${location}[${index}]`,
                rootSchema,
                depth + 1,
              ),
            );
          }
        }
      }
    } else if (schema.items !== undefined) {
      for (let index = 0; index < value.length; index += 1) {
        errors.push(
          ...validateSchema(
            value[index],
            schema.items,
            `${location}[${index}]`,
            rootSchema,
            depth + 1,
          ),
        );
      }
    }

    if (schema.contains !== undefined) {
      const matchCount = value.filter(
        (item) => validateSchema(item, schema.contains, '', rootSchema, depth + 1).length === 0,
      ).length;
      const minContains = schema.minContains ?? 1;
      if (matchCount < minContains) {
        errors.push(`${location} must contain at least ${minContains} matching item(s)`);
      }
      if (schema.maxContains !== undefined && matchCount > schema.maxContains) {
        errors.push(`${location} must contain at most ${schema.maxContains} matching item(s)`);
      }
    }
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
      errors.push(`${location} must contain at least ${schema.minProperties} properties`);
    }
    if (schema.maxProperties !== undefined && keys.length > schema.maxProperties) {
      errors.push(`${location} must contain at most ${schema.maxProperties} properties`);
    }

    if (Array.isArray(schema.required)) {
      for (const requiredKey of schema.required) {
        if (!Object.hasOwn(value, requiredKey)) {
          errors.push(`${location}.${requiredKey} is required`);
        }
      }
    }

    if (schema.propertyNames !== undefined) {
      for (const key of keys) {
        errors.push(
          ...validateSchema(
            key,
            schema.propertyNames,
            `${location} key ${JSON.stringify(key)}`,
            rootSchema,
            depth + 1,
          ),
        );
      }
    }

    const matchedKeys = new Set();
    if (isPlainObject(schema.properties)) {
      for (const [key, propertySchema] of Object.entries(schema.properties)) {
        if (!Object.hasOwn(value, key)) continue;
        matchedKeys.add(key);
        errors.push(
          ...validateSchema(
            value[key],
            propertySchema,
            `${location}.${key}`,
            rootSchema,
            depth + 1,
          ),
        );
      }
    }

    if (isPlainObject(schema.patternProperties)) {
      for (const [pattern, propertySchema] of Object.entries(schema.patternProperties)) {
        const regex = createRegExp(pattern);
        if (!regex) continue;
        for (const key of keys) {
          if (!regex.test(key)) continue;
          matchedKeys.add(key);
          errors.push(
            ...validateSchema(
              value[key],
              propertySchema,
              `${location}.${key}`,
              rootSchema,
              depth + 1,
            ),
          );
        }
      }
    }

    if (schema.additionalProperties !== undefined) {
      const declaredKeys = collectDeclaredProperties(schema, rootSchema);

      for (const key of keys) {
        if (matchedKeys.has(key) || declaredKeys.has(key)) continue;
        if (schema.additionalProperties === false) {
          errors.push(`${location}.${key} is not allowed`);
        } else if (schema.additionalProperties !== true) {
          errors.push(
            ...validateSchema(
              value[key],
              schema.additionalProperties,
              `${location}.${key}`,
              rootSchema,
              depth + 1,
            ),
          );
        }
      }
    }

    for (const [key, dependency] of Object.entries(schema.dependentRequired ?? {})) {
      if (!Object.hasOwn(value, key)) continue;
      for (const dependentKey of dependency) {
        if (!Object.hasOwn(value, dependentKey)) {
          errors.push(`${location}.${dependentKey} is required when ${location}.${key} is set`);
        }
      }
    }

    for (const [key, dependency] of Object.entries(schema.dependencies ?? {})) {
      if (!Object.hasOwn(value, key)) continue;
      if (Array.isArray(dependency)) {
        for (const dependentKey of dependency) {
          if (!Object.hasOwn(value, dependentKey)) {
            errors.push(`${location}.${dependentKey} is required when ${location}.${key} is set`);
          }
        }
      } else {
        errors.push(...validateSchema(value, dependency, location, rootSchema, depth + 1));
      }
    }
  }

  return errors;
}

// Oxlint/Oxfmt 的 configuration_schema.json 是内部结构，升级时字段可能改名。
// 这里在读取关键节点时 fail-fast，避免校验器因找不到字段而静默跳过（AN-38）。
function requireSchemaPart(value, description) {
  if (value === null || typeof value !== 'object') {
    throw new Error(
      `Unsupported configuration_schema.json: missing ${description}. ` +
        'Update tooling/scripts/validate-lint-config.mjs for the new schema layout.',
    );
  }
  return value;
}

async function main() {
  const oxlint = resolvePackage('oxlint');
  const oxfmt = resolvePackage('oxfmt');

  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, configPath);

  if (!loaded?.config) {
    throw new Error(`Cannot load ${configPath}`);
  }

  const { lint, fmt } = loaded.config;
  if (!lint) throw new Error('vite.config.ts is missing the "lint" block');
  if (!fmt) throw new Error('vite.config.ts is missing the "fmt" block');

  const lintDefinitions = requireSchemaPart(oxlint.schema.definitions, 'oxlint.schema.definitions');
  const fmtDefinitions = requireSchemaPart(oxfmt.schema.definitions, 'oxfmt.schema.definitions');

  const lintTopLevelKeys = new Set(
    Object.keys(requireSchemaPart(oxlint.schema.properties, 'oxlint.schema.properties')),
  );
  const lintRuleSchemas = requireSchemaPart(
    lintDefinitions.DummyRuleMap?.properties,
    'definitions.DummyRuleMap.properties',
  );
  const lintPluginNames = new Set(
    requireSchemaPart(
      lintDefinitions.LintPluginOptionsSchema?.enum,
      'definitions.LintPluginOptionsSchema.enum',
    ),
  );
  const lintCategoryNames = new Set(
    Object.keys(
      requireSchemaPart(
        lintDefinitions.OxlintCategories?.properties,
        'definitions.OxlintCategories.properties',
      ),
    ),
  );
  const lintOptionNames = new Set(
    Object.keys(
      requireSchemaPart(
        lintDefinitions.OxlintOptions?.properties,
        'definitions.OxlintOptions.properties',
      ),
    ),
  );
  const lintOptionSchemas = requireSchemaPart(
    lintDefinitions.OxlintOptions?.properties,
    'definitions.OxlintOptions.properties',
  );
  const lintOverrideKeys = new Set(
    Object.keys(
      requireSchemaPart(
        lintDefinitions.OxlintOverride?.properties,
        'definitions.OxlintOverride.properties',
      ),
    ),
  );
  const lintSettingsKeys = new Set(
    Object.keys(
      requireSchemaPart(
        lintDefinitions.OxlintSettings?.properties,
        'definitions.OxlintSettings.properties',
      ),
    ),
  );
  const lintSeverities = new Set(['allow', 'off', 'warn', 'error', 'deny', 0, 1, 2]);

  const lintSettingsDefinitions = {
    jest: 'JestPluginSettings',
    jsdoc: 'JSDocPluginSettings',
    'jsx-a11y': 'JSXA11yPluginSettings',
    next: 'NextPluginSettings',
    react: 'ReactPluginSettings',
    vitest: 'VitestPluginSettings',
  };

  const fmtTopLevelKeys = new Set(
    Object.keys(requireSchemaPart(oxfmt.schema.properties, 'oxfmt.schema.properties')),
  );
  const fmtOptionKeys = new Set(
    Object.keys(
      requireSchemaPart(
        fmtDefinitions.FormatConfig?.properties,
        'definitions.FormatConfig.properties',
      ),
    ),
  );
  const fmtOverrideKeys = new Set(
    Object.keys(
      requireSchemaPart(
        fmtDefinitions.OxfmtOverrideConfig?.properties,
        'definitions.OxfmtOverrideConfig.properties',
      ),
    ),
  );

  // 自定义 JS 插件规则不在 Oxlint 内置 schema 中，按插件名前缀跳过。
  const customRulePrefixes = new Set();
  const collectCustomPlugins = (plugins) => {
    for (const plugin of plugins ?? []) {
      if (typeof plugin?.name === 'string') {
        customRulePrefixes.add(`${plugin.name}/`);
      }
    }
  };
  collectCustomPlugins(lint.jsPlugins);
  for (const override of lint.overrides ?? []) {
    collectCustomPlugins(override.jsPlugins);
  }

  const isCustomRule = (name) => [...customRulePrefixes].some((prefix) => name.startsWith(prefix));

  let ruleEntryCount = 0;
  let customRuleEntryCount = 0;
  let ruleOptionEntryCount = 0;

  function checkRules(rules, scope) {
    for (const [name, value] of Object.entries(rules ?? {})) {
      ruleEntryCount += 1;

      if (isCustomRule(name)) {
        customRuleEntryCount += 1;
        continue;
      }

      if (!Object.hasOwn(lintRuleSchemas, name)) {
        fail(scope, `unknown rule "${name}"`);
        continue;
      }

      const ruleSchema = lintRuleSchemas[name];

      if (Array.isArray(value) && value.length > 1) {
        ruleOptionEntryCount += 1;
      }

      for (const error of validateSchema(value, ruleSchema, '', oxlint.schema)) {
        fail(scope, `rule "${name}" ${error}`);
      }
    }
  }

  // lint 顶层与各子块
  checkKeys(lint, lintTopLevelKeys, 'lint');
  checkKeys(lint.categories, lintCategoryNames, 'lint.categories');
  for (const [name, value] of Object.entries(lint.categories ?? {})) {
    if (!lintSeverities.has(value)) {
      fail('lint.categories', `category "${name}" has invalid severity ${JSON.stringify(value)}`);
    }
  }
  checkKeys(lint.options, lintOptionNames, 'lint.options');
  for (const [name, value] of Object.entries(lint.options ?? {})) {
    if (!Object.hasOwn(lintOptionSchemas, name)) continue;
    const propertySchema = lintOptionSchemas[name];

    for (const error of validateSchema(value, propertySchema, '', oxlint.schema)) {
      fail('lint.options', `${name} ${error}`);
    }
  }
  checkStringValues(lint.plugins, lintPluginNames, 'lint.plugins');
  checkKeys(lint.settings, lintSettingsKeys, 'lint.settings');
  for (const [name, value] of Object.entries(lint.settings ?? {})) {
    const definitionName = lintSettingsDefinitions[name];
    const definition = definitionName ? lintDefinitions[definitionName] : undefined;
    if (!definition?.properties) continue;

    const scope = `lint.settings.${name}`;
    if (!isPlainObject(value)) {
      fail(scope, 'must be an object');
      continue;
    }

    checkKeys(value, new Set(Object.keys(definition.properties)), scope);
    for (const [settingName, settingValue] of Object.entries(value)) {
      if (!Object.hasOwn(definition.properties, settingName)) continue;
      const propertySchema = definition.properties[settingName];

      for (const error of validateSchema(settingValue, propertySchema, '', oxlint.schema)) {
        fail(scope, `${settingName} ${error}`);
      }
    }
  }
  checkRules(lint.rules, 'lint.rules');

  // lint overrides
  for (const [index, override] of (lint.overrides ?? []).entries()) {
    const scope = `lint.overrides[${index}]`;
    checkKeys(override, lintOverrideKeys, scope);
    if (!override.files) fail(scope, 'missing "files"');
    checkStringValues(override.plugins, lintPluginNames, `${scope}.plugins`);
    checkRules(override.rules, `${scope}.rules`);
  }

  // fmt 顶层与各子块
  checkKeys(fmt, fmtTopLevelKeys, 'fmt');
  for (const [index, override] of (fmt.overrides ?? []).entries()) {
    const scope = `fmt.overrides[${index}]`;
    checkKeys(override, fmtOverrideKeys, scope);
    if (!override.files) fail(scope, 'missing "files"');
    checkKeys(override.options, fmtOptionKeys, `${scope}.options`);
  }

  const lintOverrideCount = (lint.overrides ?? []).length;
  const fmtOverrideCount = (fmt.overrides ?? []).length;

  console.log(`Validating ${nodePath.relative(repoRoot, configPath)}`);
  console.log(`  Oxlint ${oxlint.version}`);
  console.log(`  Oxfmt  ${oxfmt.version}`);
  console.log(
    `  lint:  ${ruleEntryCount} rule entries ` +
      `(${customRuleEntryCount} custom-plugin skipped, ${ruleOptionEntryCount} with options), ` +
      `${lintOverrideCount} overrides`,
  );
  console.log(`  fmt:   ${Object.keys(fmt).length} options, ${fmtOverrideCount} overrides`);

  if (configErrors.length > 0) {
    console.error(`\nFound ${configErrors.length} config issue(s):`);
    for (const error of configErrors) console.error(`  - ${error}`);
    process.exitCode = 1;
    return;
  }

  console.log('\nConfig matches the installed Oxlint / Oxfmt schemas.');
}

const isDirectRun =
  process.argv[1] !== undefined &&
  nodePath.basename(process.argv[1]) === 'validate-lint-config.mjs' &&
  nodePath.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  try {
    await main();
  } catch (error) {
    console.error(`lint:config failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

// 供 schema-validator.test.mjs 等测试复用。
export { requireSchemaPart, validateSchema };
