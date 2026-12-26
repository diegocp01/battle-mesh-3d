import { T } from './shared/units.js';
// [type, faction, x, metres from valley center (+ south, - north), brush radius, spacing multiplier]
// Cameras use an angled 3D top-down view (pitch ~0.72-0.82 rad) so depth, shadows and terrain read clearly.
export const SCENARIOS = [
  { name: 'The open valley', text: 'Legions, golden standards, siege engines and horse meet war elephants across the sunlit meadow.', time: 'Noon', cam: { x: 0, z: 6, yaw: 0.36, pitch: 0.72, dist: 112 },
    army: [[T.LEGION, 0, -24, 24, 9, 1], [T.LEGION, 0, 0, 26, 9, 1], [T.LEGION, 0, 24, 24, 9, 1], [T.BANNER, 0, -14, 34, 1.4, 1], [T.BANNER, 0, 14, 34, 1.4, 1], [T.ARCHER, 0, -13, 42, 9, 1], [T.ARCHER, 0, 14, 42, 9, 1], [T.CAVALRY, 0, -52, 28, 12, 1], [T.CAVALRY, 0, 52, 28, 12, 1], [T.WIZARD, 0, 0, 52, 4, 1.4], [T.CATAPULT, 0, -32, 54, 4.2, 1], [T.BALLISTA, 0, 32, 52, 3.6, 1], [T.ELEPHANT, 2, -20, -28, 11, 1.1], [T.ELEPHANT, 2, 22, -28, 11, 1.1], [T.WOLF, 2, -56, -26, 12, 1], [T.GORILLA, 2, 0, -25, 9, 1], [T.ARCHER, 2, -22, -48, 10, 1], [T.ARCHER, 2, 24, -48, 10, 1], [T.CAVALRY, 2, 58, -28, 12, 1], [T.CATAPULT, 2, 2, -58, 4.2, 1]] },
  { name: 'Ants against giants', text: 'Nearly three thousand ants, a handful of giants, no diplomacy.', time: 'Noon', cam: { x: 0, z: -56, yaw: 0.42, pitch: 0.76, dist: 94 },
    army: [[T.GIANT, 1, 0, -40, 12.5, 1], [T.ELEPHANT, 1, 34, -40, 7, 1], [T.ANT, 0, -42, -88, 13, 1], [T.ANT, 0, 0, -96, 13, 1], [T.ANT, 0, 42, -88, 13, 1]] },
  { name: 'Outbreak', text: 'Every fallen defender stands back up on the wrong side.', time: 'Dusk', cam: { x: 0, z: 62, yaw: 0.35, pitch: 0.76, dist: 110 },
    army: [[T.ZOMBIE, 3, -4, 34, 10, 1], [T.ZOMBIE, 3, 58, 82, 9, 1], [T.ZOMBIE, 3, -64, 82, 9, 1], [T.LEGION, 1, -26, 78, 7, 1], [T.LEGION, 1, 22, 74, 6, 1], [T.ARCHER, 1, -2, 98, 7, 1.2], [T.GORILLA, 1, 0, 118, 4, 1], [T.WOLF, 1, -44, 58, 6, 1]] },
  { name: 'Fire from above', text: 'Nine dragons over a legion, its archers and a few nervous wizards.', time: 'Night', cam: { x: 0, z: 24, yaw: 0.38, pitch: 0.72, dist: 124 },
    army: [...[-64, -46, -28, -10, 8, 26, 44, 62, 80].map((x, i) => [T.DRAGON, 0, x, i % 2 ? -74 : -92, 5, 1]), [T.LEGION, 1, -28, 46, 9, 1], [T.LEGION, 1, 4, 46, 9, 1], [T.ARCHER, 1, -30, 74, 10, 1], [T.LEGION, 1, 36, 52, 9, 1], [T.WIZARD, 1, 4, 76, 4, 1.4], [T.ARCHER, 1, 14, 84, 7, 1]] },
  { name: 'Four corners', text: 'Every kind of creature, four factions, one valley.', time: 'Noon', cam: { x: 0, z: 0, yaw: 0.38, pitch: 0.82, dist: 215 },
    army: [[T.LEGION, 0, -76, 62, 12, 1], [T.CAVALRY, 0, -104, 50, 10, 1], [T.ARCHER, 0, -76, 88, 10, 1], [T.GIANT, 0, -56, 92, 4, 1], [T.ANT, 1, 82, 66, 15, 1], [T.SPIDER, 1, 60, 52, 12, 1], [T.DRAGON, 1, 98, 92, 4, 1], [T.WOLF, 2, -80, -58, 13, 1], [T.GORILLA, 2, -58, -68, 10, 1], [T.ELEPHANT, 2, -92, -84, 10, 1], [T.ZOMBIE, 3, 74, -58, 13, 1], [T.WIZARD, 3, 78, -88, 7, 1], [T.ARCHER, 3, 58, -76, 9, 1]] },
  { name: 'Seven thousand', text: 'A stress test with banners. Give your graphics card a drum roll.', time: 'Noon', cam: { x: 0, z: 0, yaw: 0.45, pitch: 0.78, dist: 225 },
    army: [...[-96, -58, -20, 20, 58, 96].flatMap((x) => [[T.LEGION, 0, x, 48, 11, 1], [T.ARCHER, 0, x, 78, 11, 1]]), ...[-96, -58, -20, 20, 58, 96].flatMap((x, i) => [[i % 2 ? T.LEGION : T.ZOMBIE, 1, x, -48, 11, 1], [i % 2 ? T.ANT : T.WOLF, 1, x, -78, 11, 1.1]])] },
  { name: 'Siege of the valley', text: 'Catapults rain blazing pitch, ballistas skewer war beasts, and golden standards rally the legions.', time: 'Noon', cam: { x: 0, z: 4, yaw: 0.34, pitch: 0.74, dist: 128 },
    army: [
      [T.LEGION, 0, -34, 24, 9, 1], [T.LEGION, 0, -10, 22, 9, 1], [T.LEGION, 0, 14, 22, 9, 1], [T.LEGION, 0, 38, 24, 9, 1],
      [T.BANNER, 0, -22, 32, 1.4, 1], [T.BANNER, 0, 2, 30, 1.4, 1], [T.BANNER, 0, 26, 32, 1.4, 1],
      [T.CAVALRY, 0, -64, 30, 11, 1], [T.CAVALRY, 0, 66, 30, 11, 1],
      [T.ARCHER, 0, -20, 44, 9, 1], [T.ARCHER, 0, 22, 44, 9, 1],
      [T.BALLISTA, 0, -42, 48, 7, 1.1], [T.BALLISTA, 0, 44, 48, 7, 1.1],
      [T.CATAPULT, 0, -18, 60, 8, 1.1], [T.CATAPULT, 0, 20, 60, 8, 1.1],
      [T.ELEPHANT, 2, -32, -26, 11, 1.1], [T.ELEPHANT, 2, 32, -26, 11, 1.1],
      [T.GIANT, 2, 0, -30, 10, 1.1],
      [T.CAVALRY, 2, -62, -28, 11, 1], [T.CAVALRY, 2, 62, -28, 11, 1],
      [T.LEGION, 2, -16, -42, 8, 1], [T.LEGION, 2, 18, -42, 8, 1], [T.BANNER, 2, 0, -48, 1.4, 1],
      [T.CATAPULT, 2, -26, -58, 7.5, 1.1], [T.BALLISTA, 2, 26, -56, 6.5, 1.1],
      [T.DRAGON, 2, -36, -74, 4, 1], [T.DRAGON, 2, 36, -74, 4, 1],
    ] },
];
