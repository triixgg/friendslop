// Lobby settings a host can change. The server clamps to these; the client builds its form from them.
import { MAPS } from './maps.js';
import { WEAPONS } from './weapons.js';

export const RULES = {
  map: { label: 'Map', type: 'pick', options: Object.values(MAPS).map(m => [m.id, m.name]), def: 'floodgate' },
  size: { label: 'Team size', type: 'pick', options: [[1, '1v1'], [2, '2v2'], [3, '3v3'], [4, '4v4']], def: 2 },
  mode: { label: 'Mode', type: 'pick', options: [['tdm', 'Team deathmatch'], ['rounds', 'Elimination rounds']], def: 'tdm' },
  killGoal: { label: 'Kills to win', type: 'num', min: 5, max: 150, step: 5, def: 30, only: 'tdm' },
  minutes: { label: 'Time limit (min)', type: 'num', min: 2, max: 30, step: 1, def: 10, only: 'tdm' },
  respawn: { label: 'Respawn (sec)', type: 'num', min: 0.5, max: 10, step: 0.5, def: 2, only: 'tdm' },
  roundGoal: { label: 'Rounds to win', type: 'num', min: 1, max: 15, step: 1, def: 6, only: 'rounds' },
  roundTime: { label: 'Round time (sec)', type: 'num', min: 30, max: 240, step: 10, def: 90, only: 'rounds' },
  health: { label: 'Health', type: 'num', min: 50, max: 400, step: 25, def: 250 },
  healing: { label: 'Healing', type: 'pick', options: [['auto', 'By team size'], ['regen', 'Regen after 5 sec'], ['kill', 'Heal on kill'], ['none', 'None']], def: 'auto' },
  speed: { label: 'Move speed (%)', type: 'num', min: 70, max: 150, step: 5, def: 100 },
  friendlyFire: { label: 'Friendly fire', type: 'bool', def: false },
  headOnly: { label: 'Headshots only', type: 'bool', def: false },
  weapons: { label: 'Primaries', type: 'pick', options: [['all', 'Everyone picks'], ...WEAPONS.filter(w => w.slot === 0).map(w => [w.id, w.name + ' only'])], def: 'all' },
  fillBots: { label: 'Fill with bots', type: 'bool', def: false },
  botSkill: { label: 'Bot skill', type: 'pick', options: [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']], def: 1 },
};
/** 'By team size' means duels heal on kill and team games regenerate. */
export const healingOf = r => r.healing !== 'auto' ? r.healing : r.size === 1 ? 'kill' : 'regen';
export const HEAL_ON_KILL = 0.4;                             // share of full health
export const defaultRules = () => Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.def]));

/** Returns the cleaned value, or undefined if it isn't acceptable. */
export function cleanRule(key, value) {
  const r = Object.hasOwn(RULES, key) ? RULES[key] : null;
  if (!r) return undefined;
  if (r.type === 'bool') return typeof value === 'boolean' ? value : undefined;
  if (r.type === 'pick') return r.options.find(([v]) => v === value)?.[0];
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(r.max, Math.max(r.min, Math.round(value / r.step) * r.step)) : undefined;
}
