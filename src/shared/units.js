// Unit catalogue. Lengths are metres, speeds m/s. Humans are 1.8 m; everything else is scaled against them.
export const T = { LEGION: 0, ARCHER: 1, CAVALRY: 2, ELEPHANT: 3, ANT: 4, SPIDER: 5, WOLF: 6, GORILLA: 7, GIANT: 8, ZOMBIE: 9, DRAGON: 10, WIZARD: 11, CATAPULT: 12, BALLISTA: 13, BANNER: 14 };

const u = (o) => ({ run: o.speed * 1.4, aggro: 24, fear: 0, morale: 100, fearless: false, armor: 0, gap: 1.15, cling: null, dieT: 1.1, ...o });

export const UNITS = [
  u({ key: 'legion', name: 'Legionary', plural: 'Legionaries', color: '#c92a22', size: '1.8 m', tip: 'Dresses ranks into shield walls, throws a pilum volley, roofs itself with shields under fire.', r: 0.36, h: 1.8, hp: 110, dmg: 24, reach: 1.25, cd: 1.0, speed: 2.7, run: 4.3, mass: 1, armor: 0.2, gap: 1.05 }),
  u({ key: 'archer', name: 'Archer', plural: 'Archers', color: '#2d8a4e', size: '1.75 m', tip: 'Looses arcing volleys at 60 m and falls back when enemies close in.', r: 0.34, h: 1.75, hp: 62, dmg: 9, reach: 1.0, cd: 1.1, speed: 3.2, run: 4.8, mass: 0.9, aggro: 60, morale: 80, gap: 1.35 }),
  u({ key: 'cavalry', name: 'Cavalry', plural: 'Cavalry', color: '#2478ee', size: '2.6 m', tip: 'Lance charge hits harder with speed, rides through, wheels round and charges again.', r: 0.82, h: 2.6, hp: 190, dmg: 26, reach: 1.9, cd: 1.1, speed: 6, run: 12, mass: 6, armor: 0.15, gap: 2.6, aggro: 46, cling: [0.37, 0.84, 1.78, 0.95] }),
  u({ key: 'elephant', name: 'War elephant', plural: 'War elephants', color: '#d99a1e', size: '3.8 m', tip: 'Tramples whole ranks and carries an archer. Panics and runs amok when badly hurt.', r: 1.8, h: 3.8, hp: 2300, dmg: 95, reach: 2.1, cd: 1.9, speed: 3.6, run: 7.2, mass: 60, armor: 0.3, fear: 1.2, gap: 6.2, aggro: 40, dieT: 1.8, cling: [1.08, 0.65, 3.24, 1.84] }),
  u({ key: 'ant', name: 'Giant ant', plural: 'Giant ants', color: '#c4421a', size: '0.5 m', tip: 'Weak alone. The swarm converges and climbs anything bigger than itself.', r: 0.22, h: 0.26, hp: 28, dmg: 9, reach: 0.5, cd: 0.6, speed: 4.6, run: 6.4, mass: 0.2, fearless: true, gap: 0.62, dieT: 0.7 }),
  u({ key: 'spider', name: 'Giant spider', plural: 'Giant spiders', color: '#8442d4', size: '1.2 m span', tip: 'Webs prey from range, then leaps. Venom keeps burning. Webs can ground a dragon.', r: 0.42, h: 0.58, hp: 150, dmg: 22, reach: 0.95, cd: 1.0, speed: 5.0, run: 7.2, mass: 1.5, fearless: true, fear: 0.3, gap: 1.45, aggro: 30, dieT: 0.9, cling: [0.2, 0.2, 0.42, 0.24] }),
  u({ key: 'wolf', name: 'Wolf', plural: 'Wolves', color: '#5b8fb0', size: '0.85 m', tip: 'Circles prey until the pack gathers, then lunges in together from the flanks.', r: 0.36, h: 0.82, hp: 78, dmg: 17, reach: 0.88, cd: 0.85, speed: 5, run: 9.6, mass: 0.7, morale: 85, gap: 1.45, aggro: 34 }),
  u({ key: 'gorilla', name: 'Gorilla', plural: 'Gorillas', color: '#c8712c', size: '1.65 m', tip: 'Beats its chest to break morale, hurls rocks, and pounds the ground.', r: 0.62, h: 1.65, hp: 460, dmg: 58, reach: 1.35, cd: 1.2, speed: 3.6, run: 7.4, mass: 4, armor: 0.1, morale: 120, fear: 0.4, gap: 2.2, aggro: 32, cling: [0.42, 0.42, 1.26, 0.34] }),
  u({ key: 'giant', name: 'Giant', plural: 'Giants', color: '#9c7c58', size: '9 m', tip: 'Club sweeps launch whole ranks, and boulders fly far. Can swat a low dragon.', r: 1.7, h: 9, hp: 4600, dmg: 150, reach: 3.4, cd: 2.3, speed: 3.4, run: 4.6, mass: 130, armor: 0.25, fearless: true, fear: 1.6, gap: 7, aggro: 60, dieT: 2.3, cling: [1.0, 0.4, 7.6, 0.8] }),
  u({ key: 'zombie', name: 'Zombie', plural: 'Zombies', color: '#72b034', size: '1.75 m', tip: 'Never flees. Anything it bites and kills rises again on its side, dragons included.', r: 0.35, h: 1.75, hp: 130, dmg: 18, reach: 0.95, cd: 1.15, speed: 1.35, run: 2.5, mass: 1, fearless: true, fear: 0.25, gap: 1.2, aggro: 30 }),
  u({ key: 'dragon', name: 'Dragon', plural: 'Dragons', color: '#eb4d1e', size: '22 m wingspan', tip: 'Strafes dense formations with fire, lands to maul, takes off again.', r: 2.4, h: 4.2, hp: 4200, dmg: 130, reach: 4.2, cd: 1.7, speed: 5, run: 17, mass: 90, armor: 0.35, fearless: true, fear: 2.2, gap: 17, aggro: 200, dieT: 2.0, cling: [1.2, 0.8, 2.8, 3.0] }),
  u({ key: 'wizard', name: 'Wizard', plural: 'Wizards', color: '#3b6df5', size: '1.8 m', tip: 'Fireballs, chain lightning, a ward dome that stops missiles. Blinks out of danger.', r: 0.36, h: 1.85, hp: 95, dmg: 12, reach: 1.0, cd: 1.2, speed: 2.9, run: 4.2, mass: 0.9, aggro: 52, morale: 110, gap: 2.2 }),
  u({ key: 'catapult', name: 'Catapult', plural: 'Catapults', color: '#b55622', size: '3.6 m', tip: 'Hurls blazing pitch pots across the valley that burst into roaring fireballs.', r: 1.55, h: 2.8, hp: 520, dmg: 125, reach: 2.2, cd: 4.1, speed: 1.35, run: 1.9, mass: 42, armor: 0.3, fearless: true, gap: 5.6, aggro: 115, dieT: 1.6, cling: [0.9, 0.5, 2.2, 1.4] }),
  u({ key: 'ballista', name: 'Ballista', plural: 'Ballistas', color: '#2b919e', size: '2.6 m', tip: 'Fires heavy iron siege bolts that pierce shields, elephants, giants and dragons.', r: 1.15, h: 1.9, hp: 380, dmg: 165, reach: 1.8, cd: 2.5, speed: 1.55, run: 2.2, mass: 24, armor: 0.25, fearless: true, gap: 4.4, aggro: 105, dieT: 1.4, cling: [0.7, 0.4, 1.5, 1.0] }),
  u({ key: 'banner', name: 'Standard', plural: 'Standards', color: '#f2c12e', size: '2.8 m', tip: 'Carries the golden legion eagle, rallying nearby allies with iron morale and battle fervor.', r: 0.42, h: 2.6, hp: 220, dmg: 30, reach: 1.45, cd: 0.9, speed: 2.9, run: 4.5, mass: 1.3, armor: 0.3, morale: 160, fearless: true, gap: 1.5, aggro: 32 }),
];
export const UNIT_COUNT = UNITS.length;

export const TEAMS = [
  { key: 'crimson', name: 'Crimson', color: '#e02b22' },
  { key: 'azure', name: 'Azure', color: '#2478ee' },
  { key: 'gold', name: 'Gold', color: '#f5b81d' },
  { key: 'violet', name: 'Violet', color: '#9d46ee' },
];
export const FACTION_MAX = UNIT_COUNT;
export const PALETTE_COLORS = [...TEAMS.map((t) => t.color), ...UNITS.map((u) => u.color)];
export const colorIdxOf = (team, ffa) => (ffa ? TEAMS.length + (team | 0) : (team | 0));
export function factionInfo(id, ffa) {
  if (ffa) {
    const u = UNITS[id] || UNITS[0];
    return { key: u.key, name: u.plural, singular: u.name, color: u.color };
  }
  const t = TEAMS[id] || TEAMS[0];
  return { key: t.key, name: t.name, singular: t.name, color: t.color };
}

export const CLIP = { IDLE: 0, WALK: 1, RUN: 2, ATTACK: 3, SPECIAL: 4, GUARD: 5, ROOF: 6, DIE: 7, AIR: 8, RISE: 9, FLY: 10, TAUNT: 11 };
export const CLIP_COUNT = 12;
export const FLAG = { UNDEAD: 1, BURN: 2, HIT: 4, WEB: 8, VENOM: 16, FLEE: 32, DEAD: 64, AIR: 128, FROZEN: 256, BUFF: 1024 };
export const hpPctOf = (flags) => ((flags | 0) >> 12) & 127;
export const EV = { HIT: 1, DEATH: 2, BLAST: 3, BOLT: 4, FIRE: 5, DUST: 6, SHOOT: 7, STICK: 8, CORPSE: 9, BLINK: 10, RISE: 11, ROAR: 12, TREE: 13, SPLASH: 14, SWING: 15, CAST: 16, TREE_FALL: 17, DEBRIS: 18, STEP: 19, LANDMARK: 20 };
export const PK = { ARROW: 0, PILUM: 1, ROCK: 2, BOULDER: 3, FIREBALL: 4, WEB: 5, METEOR: 6, PITCH: 7, BOLT_HV: 8 };
export const ESTRIDE = 11;  // floats per event
export const USTRIDE = 12;  // floats per unit in a snapshot: x y z yaw | pitch roll type team | flags clip time uid
export const PSTRIDE = 7;   // x y z vx vy vz kind
export const MAX_UNITS = 14000;
