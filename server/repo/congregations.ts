// Congregations of one church (e.g. English, Chinese and Indonesian services that are legally one church).
// Services, service templates, members and groups can belong to one; lists can be filtered by it. A church with
// no congregations defined sees none of this.
import type { L10n, Lang } from '../../shared/types.ts';
import { all, get, run, tx } from '../db.ts';
import { BadRequest, Conflict, table } from '../lib/table.ts';

export interface Congregation {
  id: number;
  name: L10n;
  /** short label on badges, e.g. "EN", "华", "ID" */
  code: string;
  /** the languages its services normally use (new services start with these) */
  languages: Lang[];
  color: string;
  sort: number;
  active: boolean;
}

export const congregations = table<Congregation>({
  name: 'congregations',
  cols: ['name', 'code', 'languages', 'color', 'sort', 'active'],
  json: ['name', 'languages'],
  bool: ['active'],
});

export const listCongregations = () => congregations.list('', [], 'sort, id');

const hasText = (l?: L10n) => !!l && Object.values(l).some((v) => v?.trim());

export function saveCongregation(id: number | null, input: Partial<Congregation>): Congregation {
  if (input.name !== undefined && !hasText(input.name)) throw new BadRequest('Give the congregation a name');
  if (input.code !== undefined) input.code = input.code.trim().slice(0, 8);
  if (!id) {
    if (!hasText(input.name)) throw new BadRequest('Give the congregation a name');
    const sort = (all<{ s: number | null }>('SELECT MAX(sort) AS s FROM congregations')[0]?.s ?? 0) + 1;
    return congregations.insert({ languages: [], color: '#64748b', active: true, sort, ...input, code: input.code || '' });
  }
  return congregations.update(id, input);
}

/**
 * Delete a congregation: services, templates, members and groups that belonged to it simply lose the tag. All of it or
 * nothing. Refused while accounts are limited to it (without it they would see the whole church) and once posted
 * journals carry it (the books don't change after posting): it can be made inactive instead.
 */
export function deleteCongregation(id: number) {
  congregations.get(id);
  const accounts = all<{ display_name: string }>('SELECT display_name FROM users WHERE congregation_id = ? ORDER BY display_name', id).map((u) => u.display_name);
  if (accounts.length) {
    const names = accounts.slice(0, 5).join(', ') + (accounts.length > 5 ? ' …' : '');
    throw new Conflict(`Accounts are limited to this congregation (${names}): without it they would see the whole church. Change them in Settings → User accounts first.`);
  }
  const posted = get("SELECT 1 FROM bk_lines l JOIN bk_journals j ON j.id = l.journal_id WHERE l.congregation_id = ? AND j.status = 'posted' LIMIT 1", id);
  if (posted) throw new Conflict('Posted journals carry this congregation, and they can’t be changed. Untick Active instead: it is no longer offered, and its records stay as they are.');
  tx(() => {
    for (const t of ['services', 'templates', 'people', 'groups']) run(`UPDATE ${t} SET congregation_id = NULL WHERE congregation_id = ?`, id);
    congregations.remove(id);
  });
}

/** Find a congregation by id, code or name (any language), for agents and CSV files. */
export function findCongregation(ref: string | number | null | undefined): Congregation | undefined {
  if (ref == null || ref === '') return undefined;
  const list = listCongregations();
  if (typeof ref === 'number' || /^\d+$/.test(String(ref))) return list.find((c) => c.id === Number(ref));
  const s = String(ref).trim().toLowerCase();
  return list.find((c) => c.code.toLowerCase() === s || Object.values(c.name).some((n) => n?.trim().toLowerCase() === s));
}
