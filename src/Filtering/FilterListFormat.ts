import type Config from '../config/Config';
import { parseReplyCount } from './FilterRule';

const MAX_BYTES = 128 * 1024;
const MAX_RULES = 2000;
const MAX_LINE_LENGTH = 2048;

// New Advanced fields and actions need an explicit decision before a publisher can use them.
const fields = [
  'general', 'postID', 'replycount', 'name', 'uniqueID', 'tripcode', 'capcode', 'pass',
  'email', 'subject', 'comment', 'flag', 'filename', 'dimensions', 'filesize', 'MD5',
] as const satisfies readonly (keyof typeof Config.filter)[];
const allowedFields = new Set<string>(fields);
const regexFields = new Set<string>(fields.filter(field => !['general', 'replycount', 'uniqueID', 'MD5'].includes(field)));
const defaultTypes = ['subject', 'name', 'filename', 'comment'];

export interface SubscribedHideRule {
  types: readonly string[];
  regexp: string | RegExp;
  cmp?: (count: number) => boolean;
  boards?: string;
  exclude?: string;
  mask: number;
  stub?: boolean;
  reason?: string;
  poster: boolean;
  replies: boolean;
}

// Allow slashes inside regex character classes, escaped regex literals and exact IDs.
// Stop at the first delimiter so a slash in a reason cannot consume other options.
function splitHidePattern(line: string, literal: boolean) {
  let inClass = false;
  for (let i = 1; line.startsWith('/') && i < line.length; i++) {
    const ch = line[i];
    if (!literal && ch === '\\') {
      i++;
      continue;
    }
    if (!literal && ch === '[') inClass = true;
    if (ch === ']') inClass = false;
    if (inClass || ch !== '/') continue;

    const tail = /^([a-z]*)(?:;|$)/.exec(line.slice(i + 1));
    if (tail) {
      const flags = tail[1];
      if (literal ? flags !== '' : !/^[dimsuv]*$/.test(flags)) throw new Error('Unsupported pattern flags.');
      return { source: line.slice(1, i), flags, options: line.slice(i + 1 + tail[0].length) };
    }
  }
  throw new Error('Expected a /pattern/ followed by optional semicolon-separated options.');
}

function compileFilterPattern(field: string, source: string, flags: string) {
  let regexp: string | RegExp;
  let cmp: ((count: number) => boolean) | undefined;
  if (field === 'uniqueID' || field === 'MD5') {
    regexp = source;
  } else if (field === 'replycount') {
    regexp = source;
    cmp = parseReplyCount(regexp);
    if (!cmp) throw new Error('Reply count filters take a number with an optional comparison operator, e.g. /<10/ or />=300/.');
  } else {
    regexp = new RegExp(source, flags);
  }
  return { regexp, cmp };
}

function parseHideRule(field: string, line: string): SubscribedHideRule {
  if (line.length > MAX_LINE_LENGTH) throw new Error('Rule is too long.');
  const literal = field === 'uniqueID' || field === 'MD5' || field === 'replycount';
  const { source, flags, options } = splitHidePattern(line, literal);
  const rule: SubscribedHideRule = {
    ...compileFilterPattern(field, source, flags),
    types: field === 'general' ? defaultTypes : [field],
    mask: 0,
    poster: false,
    replies: false,
  };

  const seen = new Set<string>();
  for (const part of options.split(';')) {
    const option = part.trim();
    if (!option) continue;
    const colon = option.indexOf(':');
    const name = colon < 0 ? option : option.slice(0, colon);
    const value = colon < 0 ? undefined : option.slice(colon + 1);
    if (seen.has(name)) throw new Error('Duplicate filter option.');
    seen.add(name);
    switch (name) {
      case 'hide':
      case 'poster':
      case 'replies':
        if (value !== undefined) break;
        if (name === 'poster') rule.poster = true;
        if (name === 'replies') rule.replies = true;
        continue;
      case 'boards':
      case 'exclude':
        if (!value || !/^[^;,\s]+(?:,[^;,\s]+)*$/u.test(value)) break;
        // Board IDs will be URL-encoded when the site's board map is available.
        encodeURIComponent(value);
        rule[name] = value;
        continue;
      case 'op':
      case 'file':
        if (value !== 'no' && value !== 'only') break;
        if (name === 'op') rule.mask |= value === 'no' ? 1 : 2;
        else rule.mask |= value === 'no' ? 4 : 8;
        continue;
      case 'stub':
        if (value !== 'yes' && value !== 'no') break;
        rule.stub = value === 'yes';
        continue;
      case 'reason':
        if (!value || value.includes('$')) break;
        rule.reason = value;
        continue;
      case 'type': {
        if (field !== 'general' || !value) break;
        const types = value.split(',');
        if (!types.every(type => type.split('+').every(key => regexFields.has(key)))) break;
        rule.types = types;
        continue;
      }
    }
    throw new Error('Unsupported or invalid hide-rule option.');
  }
  return rule;
}

export function parseFilterList(source: string) {
  if (source.length > MAX_BYTES || new TextEncoder().encode(source).length > MAX_BYTES) {
    throw new Error('The list exceeds 128 KiB.');
  }

  const rules = new Map<string, SubscribedHideRule[]>();
  let fieldRules: SubscribedHideRule[] | undefined;
  let field = '';
  let count = 0;
  for (const [index, rawLine] of source.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    try {
      if (/[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/.test(rawLine)) throw new Error('Unexpected control character.');
      const section = line.match(/^\[([^\]]+)\]$/);
      if (section) {
        field = section[1];
        if (!allowedFields.has(field)) throw new Error('Unknown filter field.');
        fieldRules = rules.get(field) ?? [];
        rules.set(field, fieldRules);
      } else {
        if (!fieldRules) throw new Error('Expected a filter field such as [comment].');
        if (++count > MAX_RULES) throw new Error(`The list exceeds ${MAX_RULES} rules.`);
        fieldRules.push(parseHideRule(field, line));
      }
    } catch (error) {
      throw new Error(`Line ${index + 1}: ${(error as Error).message}`);
    }
  }
  if (!rules.size) throw new Error('The list must contain a filter field such as [comment].');
  return { rules, count };
}
