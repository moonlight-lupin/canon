// Shared building blocks for MCP tool definitions. Each feature file (services.ts, library.ts, volunteers.ts,
// people.ts, groups.ts) exports a ToolDef[] array which server/mcp.ts merges into the tool table.
import { isSqliteError } from '../lib/sqlite.ts';
import { z, ZodError } from 'zod';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { FieldPrivacy, ModuleAccess, ModuleKey } from '../../shared/types.ts';
import type { OptionalModule } from '../../shared/modules.ts';
import { RefError } from '../../shared/bible.ts';
import { db, tx } from '../db.ts';
import type { McpAuth } from '../oauth.ts';
import { churchToday } from '../lib/dates.ts';

export type Access = 'read' | 'write';
export interface Ctx {
  auth: McpAuth;
  /** member contact details / birth dates / notes may be returned */
  pii: boolean;
  /** the church's member fields marked sensitive may be returned and changed (absent = as pii) */
  sensitive?: boolean;
  /** new visitors on service records: none, names & follow-up, or with contact details (absent = none) */
  visitors?: 'off' | 'names' | 'contact';
  /** songs' sheet music may be listed and its pictures returned */
  scores?: boolean;
  /** whose melodies may be read and written: none, public-domain songs', or every song's (absent = none) */
  melodies?: 'off' | 'public_domain' | 'licensed';
  /** effective access per module on this connection (absent = none: checks fail closed) */
  levels?: Record<ModuleKey, ModuleAccess>;
  /** the address this client reached Canon at (for links in results), without a trailing slash */
  base?: string;
}

/** May this request read `module`? Used where one tool adds data from another module (e.g. song usage from services). */
export const canRead = (ctx: Ctx | undefined, module: ModuleKey) => !!ctx?.levels && ctx.levels[module] !== 'off';
// Handlers receive arguments already validated against `input` by the MCP SDK.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Args = Record<string, any>;

export interface ToolDef {
  name: string;
  module: ModuleKey;
  access: Access;
  title: string;
  description: string;
  input: Record<string, z.ZodType>;
  annotations: ToolAnnotations;
  /** only offered when the admin exposes member PII */
  requiresPii?: boolean;
  /** only offered when the administrator shares sheet music (Library → Sheet music) */
  requiresScores?: boolean;
  /** only offered when the administrator shares melodies (Library → Melodies: public-domain songs, or all songs) */
  requiresMelodies?: boolean;
  /** offered on every connection, whatever the module settings (canon_whoami) */
  always?: boolean;
  /** follows the connection's module setting but not the person's role: the person's own records (expense claims) */
  own?: boolean;
  /** fields of the answer that people outside the office typed (visitors, claimants, payers …): said with every answer */
  outside?: string;
  /** a part of Canon (Settings → Modules) the tool needs besides its own module, e.g. the calendar's meetings */
  switch?: OptionalModule;
  handler: (args: Args, ctx: Ctx) => unknown;
}

/** A result with pictures (e.g. pages of sheet music): the JSON first, then each image as MCP image content. */
export class WithImages {
  data: unknown;
  images: { mime: string; base64: string }[];
  constructor(data: unknown, images: { mime: string; base64: string }[]) {
    this.data = data;
    this.images = images;
  }
}

export const RO: ToolAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const WRITE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const DESTRUCTIVE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };

export const Id = z.number().int().positive();
export const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
export const Limit = (def: number, max: number) => z.number().int().min(1).max(max).default(def).describe(`max ${max}`);

export const today = () => churchToday();
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- personal data

/**
 * A register row as an agent may see it: only the fields marked where they are defined (shared/types.ts
 * PERSON_FIELDS, HOUSEHOLD_FIELDS, COWORKER_FIELDS), the personal ones only when personal data is shared. A column
 * that isn't marked is left out (fail closed).
 */
export function shareFields<T extends object>(row: T, fields: Record<string, FieldPrivacy>, pii: boolean): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (fields[k] === 'shared' || (pii && fields[k] === 'personal')) out[k] = v;
  return out as Partial<T>;
}

/** Refuse writing personal fields on a connection that may not read them (an agent overwriting what it can't see). */
export function refusePersonal(input: object | undefined, fields: Record<string, FieldPrivacy>, pii: boolean) {
  if (pii || !input) return;
  const named = Object.keys(input).filter((k) => fields[k] === 'personal' && (input as Record<string, unknown>)[k] !== undefined);
  if (named.length) throw new InputError(`${named.join(', ')}: members' personal data is not shared with AI agents on this connection, so it can't be changed here either.`);
}

// ---------------------------------------------------------------- errors

/** A batch whose operations did not all succeed; nothing was applied. */
export class BatchError extends Error {
  status = 400;
  errors: { index: number; op: string; error: string }[];
  constructor(errors: { index: number; op: string; error: string }[], total: number) {
    super(`${errors.length} of ${total} operation${total > 1 ? 's' : ''} failed — nothing was applied. Fix them and send the whole batch again.`);
    this.errors = errors;
  }
}

export class InputError extends Error {
  status = 400;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ZodError) return e.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
  if (e instanceof RefError) return e.message;
  const err = e as { status?: number; message?: string; code?: string };
  if (isSqliteError(err) && /UNIQUE|FOREIGN KEY|CHECK/.test(err.message ?? '')) {
    return `Conflict: ${/FOREIGN KEY/.test(err.message ?? '') ? 'a referenced record does not exist or is still in use' : err.message}`;
  }
  if (err.status && err.status < 500 && err.message) return err.message;
  console.error('[mcp] tool error', e);
  return 'Internal error';
}

/**
 * Apply a batch of operations all-or-nothing. Every operation runs (each in its own savepoint, so a failed one
 * leaves no trace) so that all problems are reported at once; if any failed, the whole transaction is rolled back
 * and a BatchError lists the per-operation errors.
 */
export function runBatch<O extends { op: string }, R>(ops: O[], apply: (op: O, index: number) => R): R[] {
  return tx(() => {
    const results: R[] = [];
    const errors: { index: number; op: string; error: string }[] = [];
    ops.forEach((op, i) => {
      db.exec('SAVEPOINT mcp_batch_op');
      try {
        results.push(apply(op, i));
        db.exec('RELEASE mcp_batch_op');
      } catch (e) {
        db.exec('ROLLBACK TO mcp_batch_op');
        db.exec('RELEASE mcp_batch_op');
        errors.push({ index: i, op: op.op, error: errorMessage(e) });
      }
    });
    if (errors.length) throw new BatchError(errors, ops.length);
    return results;
  });
}

/** One tool with several views (0.21.5): an option that belongs to another view would be ignored without a word, so it is refused. */
export function viewOptions(a: Args, key: string, view: string, options: Record<string, readonly string[]>) {
  const stray = Object.keys(a).filter((k) => k !== key && a[k] !== undefined && !options[view].includes(k));
  if (stray.length) throw new InputError(`${stray.join(', ')}: not for ${key} "${view}".`);
}

/** `need(a.x, 'x', 'add')` — a field required by one op type of a flat batch schema. */
export function need<T>(v: T | null | undefined, field: string, op: string): T {
  if (v === undefined || v === null) throw new InputError(`${field} is required for "${op}"`);
  return v;
}

// ---------------------------------------------------------------- multilingual updates

type L10nValue = Record<string, string>;

/**
 * Merge a multilingual value from an agent's update into the stored one: languages in the patch replace only
 * those languages, other languages are kept, and an empty string removes a language. Agents usually add or fix
 * one language at a time, so replacing the whole value would silently delete the others.
 */
export function mergeL10n(cur: L10nValue | null | undefined, patch: L10nValue): L10nValue {
  const out: L10nValue = { ...(cur ?? {}) };
  for (const [lang, text] of Object.entries(patch)) {
    if (text === '') delete out[lang];
    else out[lang] = text;
  }
  return out;
}

/**
 * Merge labelled multilingual entries (song stanzas, text parts) by label: a patch entry with a known label
 * merges into that entry (via `merge`), a new label is appended, entries not mentioned are kept in place.
 * An entry left with no text in any language is dropped.
 */
export function mergeLabelled<T extends { label: string }>(cur: T[] | null | undefined, patch: T[], merge: (a: T, b: T) => T, isEmpty: (x: T) => boolean): T[] {
  const out = [...(cur ?? [])];
  for (const p of patch) {
    const i = out.findIndex((x) => x.label === p.label);
    if (i >= 0) out[i] = merge(out[i], p);
    else out.push(p);
  }
  return out.filter((x) => !isEmpty(x));
}

/** Patch with each listed multilingual field merged into the stored row (fields absent from the patch untouched). */
export function mergeL10nFields<T extends object>(cur: T, patch: Partial<T>, keys: (keyof T)[]): Partial<T> {
  const out = { ...patch };
  for (const k of keys) {
    const p = patch[k];
    if (p && typeof p === 'object' && !Array.isArray(p)) out[k] = mergeL10n(cur[k] as L10nValue | null, p as L10nValue) as T[keyof T];
  }
  return out;
}

export const L10N_MERGE_NOTE = 'Multilingual fields merge by language: send only the languages you are adding or changing — the others are kept; "" removes a language.';
