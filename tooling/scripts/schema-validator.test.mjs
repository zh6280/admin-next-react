import { describe, expect, it } from 'vite-plus/test';

import { requireSchemaPart, validateSchema } from './validate-lint-config.mjs';

const rootSchema = {
  definitions: {
    flag: { type: 'boolean' },
  },
};

const validate = (value, schema) => validateSchema(value, schema, '', rootSchema);

describe('validateSchema', () => {
  it('validates types, enums, and tuple items', () => {
    expect(validate('error', { type: 'string', enum: ['error', 'warn'] })).toEqual([]);
    expect(validate('off', { type: 'string', enum: ['error', 'warn'] })).not.toEqual([]);
    expect(
      validate(['error', 2], {
        type: 'array',
        items: [{ type: 'string' }, { type: 'integer' }],
        minItems: 2,
        maxItems: 2,
      }),
    ).toEqual([]);
    expect(
      validate(['error', '2'], {
        type: 'array',
        items: [{ type: 'string' }, { type: 'integer' }],
        minItems: 2,
        maxItems: 2,
      }),
    ).not.toEqual([]);
  });

  it('resolves $ref definitions', () => {
    expect(validate(true, { $ref: '#/definitions/flag' })).toEqual([]);
    expect(validate('true', { $ref: '#/definitions/flag' })).not.toEqual([]);
  });

  it('requires exactly one oneOf branch to match', () => {
    const schema = {
      oneOf: [{ type: 'number' }, { type: 'integer' }],
    };

    expect(validate(1.5, schema)).toEqual([]);
    expect(validate(1, schema)).toHaveLength(1);
    expect(validate('1', schema)).toHaveLength(1);
  });

  it('allows properties declared in allOf when additionalProperties is false', () => {
    const schema = {
      type: 'object',
      allOf: [{ properties: { name: { type: 'string' } } }],
      additionalProperties: false,
    };

    expect(validate({ name: 'admin' }, schema)).toEqual([]);
    expect(validate({ other: true }, schema)).toHaveLength(1);
  });

  it('rejects unknown properties when additionalProperties is false', () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      additionalProperties: false,
    };

    expect(validate({ name: 'admin' }, schema)).toEqual([]);
    expect(validate({ name: 'admin', other: true }, schema)).toHaveLength(1);
  });

  it('treats format as an annotation, not an assertion', () => {
    expect(validate('not-an-email', { type: 'string', format: 'email' })).toEqual([]);
  });
});

describe('requireSchemaPart', () => {
  it('returns objects and arrays', () => {
    expect(requireSchemaPart({ a: 1 }, 'demo')).toEqual({ a: 1 });
    expect(requireSchemaPart([1, 2], 'demo')).toEqual([1, 2]);
  });

  it('fails fast when the schema layout changes', () => {
    expect(() => requireSchemaPart(undefined, 'demo')).toThrow(/missing demo/);
    expect(() => requireSchemaPart(null, 'demo')).toThrow(/missing demo/);
    expect(() => requireSchemaPart('x', 'demo')).toThrow(/missing demo/);
  });
});
