// Lobby settings a host can change. The server clamps to these; the client builds its form from them.
import { MAPS } from './maps.js';
import { WEAPONS } from './weapons.js';

/** The two sides. Their colours are lobby settings, `color0` and `color1`. */
export const TEAMS = ['Team Alpha', 'Team Bravo'];

export const RULES = {
  map: { label: 'Map', type: 'pick', options: Object.values(MAPS).map(m => [m.id, m.name + (m.sites ? ' (search and destroy)' : '')]), def: 'floodgate' },
  time: { label: 'Time of day', type: 'pick', options: [['day', 'Day'], ['night', 'Night']], def: 'day' },
  size: { label: 'Team size', type: 'pick', options: [[1, '1v1'], [2, '2v2'], [3, '3v3'], [4, '4v4']], def: 2 },
  mode: { label: 'Mode', type: 'pick', options: [['tdm', 'Team deathmatch'], ['rounds', 'Elimination rounds'], ['snd', 'Search and destroy']], def: 'tdm' },
  killGoal: { label: 'Kills to win', type: 'num', min: 5, max: 150, step: 5, def: 30, only: 'tdm' },
  minutes: { label: 'Time limit (min)', type: 'num', min: 2, max: 30, step: 1, def: 10, only: 'tdm' },
  respawn: { label: 'Respawn (sec)', type: 'num', min: 0.5, max: 10, step: 0.5, def: 2, only: 'tdm' },
  roundGoal: { label: 'Rounds to win', type: 'num', min: 1, max: 15, step: 1, def: 6, only: 'rounds snd' },
  plantTime: { label: 'Time to plant (sec)', type: 'num', min: 30, max: 300, step: 10, def: 120, only: 'snd' },
  fuse: { label: 'Time to defuse (sec)', type: 'num', min: 15, max: 90, step: 5, def: 40, only: 'snd' },
  roundTime: { label: 'Round time (sec)', type: 'num', min: 30, max: 240, step: 10, def: 90, only: 'rounds' },
  health: { label: 'Health', type: 'num', min: 50, max: 400, step: 25, def: 250 },
  speed: { label: 'Move speed (%)', type: 'num', min: 70, max: 150, step: 5, def: 100 },
  friendlyFire: { label: 'Friendly fire', type: 'bool', def: false },
  headOnly: { label: 'Headshots only', type: 'bool', def: false },
  weapons: { label: 'Primaries', type: 'pick', options: [['all', 'Everyone picks'], ...WEAPONS.filter(w => w.slot === 0).map(w => [w.id, w.name + ' only'])], def: 'all' },
  fillBots: { label: 'Fill with bots', type: 'bool', def: false },
  botSkill: { label: 'Bot skill', type: 'pick', options: [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']], def: 1 },
  color0: { label: TEAMS[0] + ' color', type: 'color', def: '#8420f0' },
  color1: { label: TEAMS[1] + ' color', type: 'color', def: '#d9dde2' },
};
export const defaultRules = () => Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.def]));

/** Search and destroy has its own map, and that map is for nothing else. Call after changing `key`. */
export function pairMap(rules, key) {
  const snd = !!MAPS[rules.map].sites;
  if (snd === (rules.mode === 'snd')) return rules;
  if (key === 'map') rules.mode = snd ? 'snd' : 'tdm';
  else rules.map = rules.mode === 'snd' ? Object.values(MAPS).find(m => m.sites).id : RULES.map.def;
  return rules;
}

/** Returns the cleaned value, or undefined if it isn't acceptable. */
export function cleanRule(key, value) {
  const r = Object.hasOwn(RULES, key) ? RULES[key] : null;
  if (!r) return undefined;
  if (r.type === 'color') return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
  if (r.type === 'bool') return typeof value === 'boolean' ? value : undefined;
  if (r.type === 'pick') return r.options.find(([v]) => v === value)?.[0];
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(r.max, Math.max(r.min, Math.round(value / r.step) * r.step)) : undefined;
}
