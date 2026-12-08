import { Effect, Schema, SchemaTransformation } from "effect";
import { z } from "zod";
import { withEffectInput } from "./effect-read";

// The Zod view retains its real shape, check types, and diagnostics for public consumers,
// CLI materialization and MCP discovery. The Effect codec drives first-party decoding.
class Field<Z extends z.ZodType> {
  constructor(
    readonly schema: Schema.Codec<z.output<Z>>,
    readonly zod: Z,
  ) {}
  optional() {
    return view(Schema.optional(this.schema), this.zod.optional());
  }
  default(value: Exclude<z.output<Z>, undefined>) {
    return view(
      this.schema.pipe(Schema.withDecodingDefaultType(Effect.sync(() => structuredClone(value)))),
      this.zod.default(value),
    );
  }
  describe(description: string) {
    return view(this.schema.annotate({ description }), this.zod.describe(description));
  }
}

function view<Z extends z.ZodType>(schema: Schema.Constraint, zod: Z): Field<Z> {
  const field = new Field(schema as Schema.Codec<z.output<Z>>, zod);
  fieldViews.set(zod, field);
  return field;
}

type FieldMap = Record<string, Field<z.ZodType>>;
const fieldViews = new WeakMap<z.ZodType, Field<z.ZodType>>();
type ZodShape<F extends FieldMap> = { [K in keyof F]: F[K]["zod"] };
type RuleIssue = { message: string; params?: { code: string } };
type Rule = (value: Record<string, unknown>) => RuleIssue | undefined;

function project<F extends FieldMap>(fields: F): ZodShape<F> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, field.zod]),
  ) as ZodShape<F>;
}

function struct<F extends FieldMap>(fields: F) {
  const entries = Object.entries(fields);
  // Effect's Struct({}) means any non-nullish value, not a strict empty object.
  const schema = entries.length
    ? Schema.Struct(Object.fromEntries(entries.map(([key, field]) => [key, field.schema])))
    : Schema.Record(Schema.String, Schema.Never);
  return view(schema, z.strictObject(project(fields)));
}

function object<F extends FieldMap>(fields: F, rules: readonly Rule[] = []) {
  const { schema, zod } = struct(fields);
  if (!rules.length) return withEffectInput(zod, schema);
  const check = rules.reduce(
    (codec, rule) => codec.check(Schema.makeFilter((value) => rule(value)?.message ?? true)),
    schema,
  );
  return withEffectInput(
    zod.superRefine((value, ctx) => {
      for (const rule of rules) {
        const issue = rule(value);
        if (issue) ctx.addIssue({ code: "custom", ...issue });
      }
    }),
    check,
  );
}

function text(options: { min?: number; max?: number; pattern?: RegExp; url?: boolean } = {}) {
  const { min, max, pattern, url } = options;
  let schema = Schema.String,
    zod = z.string();
  if (min !== undefined) {
    schema = schema.check(Schema.isMinLength(min));
    zod = zod.min(min);
  }
  if (max !== undefined) {
    schema = schema.check(Schema.isMaxLength(max));
    zod = zod.max(max);
  }
  if (pattern) {
    schema = schema.check(Schema.isPattern(pattern));
    zod = zod.regex(pattern);
  }
  return url
    ? view(
        schema.check(Schema.makeFilter((value) => URL.canParse(value.trim()))).pipe(
          Schema.decode(
            SchemaTransformation.transform({
              decode: (value) => value.trim().replace(/[\t\n\r]/g, ""),
              encode: (value) => value,
            }),
          ),
        ),
        zod.url(),
      )
    : view(schema, zod);
}

function number(
  options: { integer?: boolean; positive?: boolean; min?: number; max?: number } = {},
) {
  const { integer, positive, min, max } = options;
  let schema = Schema.Finite,
    zod = z.number();
  if (integer) {
    schema = schema.check(Schema.isInt());
    zod = zod.int();
  }
  if (positive) {
    schema = schema.check(Schema.isGreaterThan(0));
    zod = zod.positive();
  }
  if (min !== undefined) {
    schema = schema.check(Schema.isGreaterThanOrEqualTo(min));
    zod = zod.min(min);
  }
  if (max !== undefined) {
    schema = schema.check(Schema.isLessThanOrEqualTo(max));
    zod = zod.max(max);
  }
  return view(schema, zod);
}

/**
 * Constructs the Effect codec and its compatible Zod view from each authored field declaration.
 */
export const authored = {
  object,
  struct,
  strippingObject: <F extends FieldMap>(fields: F) =>
    withEffectInput(z.object(project(fields)), struct(fields).schema, false),
  text,
  number,
  uppercase: () =>
    view(
      Schema.String.pipe(Schema.decode(SchemaTransformation.toUpperCase())),
      z.string().toUpperCase(),
    ),
  boolean: () => view(Schema.Boolean, z.boolean()),
  bytes: () => view(Schema.Uint8Array, z.instanceof(Uint8Array)),
  oneOf: <const T extends readonly [string, ...string[]]>(values: T) =>
    view(Schema.Literals(values), z.enum(values)),
  literal: <const T extends string | number>(value: T) =>
    view(Schema.Literal(value), z.literal(value)),
  array: <T extends z.ZodType>(field: Field<T>, min?: number) => {
    const schema = Schema.Array(field.schema),
      zod = z.array(field.zod);
    return min === undefined
      ? view(schema, zod)
      : view(schema.check(Schema.isMinLength(min)), zod.min(min));
  },
  union: <L extends z.ZodType, R extends z.ZodType>(left: Field<L>, right: Field<R>) =>
    view(Schema.Union([left.schema, right.schema]), z.union([left.zod, right.zod])),
  record: () =>
    view(
      Schema.Record(Schema.String, Schema.Unknown).pipe(
        Schema.decode(
          SchemaTransformation.transform({
            decode: (record) =>
              Object.fromEntries(Object.entries(record).filter(([key]) => key !== "__proto__")),
            encode: (record) => record,
          }),
        ),
      ),
      z.record(z.string(), z.unknown()),
    ),
};

/**
 * Fields shared by catalog commands that accept a repository selector.
 */
export const repositorySelector = text({ pattern: /^[^/\s]+\/[^/\s]+$/ });

/**
 * Optional host and repository fields for catalog commands that support inference.
 */
export const repositoryFields = {
  host: text({ min: 1 }).optional(),
  repo: repositorySelector.optional(),
};

/**
 * Builds a strict wire projection without copying cross-field refinements from the command.
 * @param shape The included Zod compatibility fields, previously produced by authored codecs.
 * @returns A Zod object paired with Effect decoding of the projected fields.
 */
export function projectInput(shape: z.ZodRawShape) {
  const fields: FieldMap = {};
  for (const [key, zod] of Object.entries(shape)) {
    const field = fieldViews.get(zod as z.ZodType);
    if (!field) throw new Error(`Missing authored codec for projected field: ${key}`);
    fields[key] = field;
  }
  return object(fields);
}
