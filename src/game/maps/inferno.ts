/** Cypress Quarter — diagonal layout: attackers start south-west, the defenders north-east,
 * a courtyard site in the north-west and a plaza site in the south-east, joined by a crooked centre. */
import { box, crate, perimeter, siteDef, type MapDef, type Pt } from "../mapkit";
import type { Face } from "../mapkit";

const spawns = (pts: [number, number][]): Pt[] => pts.map(([x, z]) => ({ x, z }));
const win = (x: number, z: number, face: Face, y: number) => ({ x, z, face, y });

export const inferno: MapDef = {
  id: "inferno",
  nameKey: "map.inferno",
  descKey: "map.inferno.desc",
  boxes: [
    ...perimeter("plaster"),

    // West row of houses: the attackers' lane to the north-west courtyard
    box(-38, 8, -30, 20, 6.2, "brick"),
    // North-east houses: the defenders' lane down to the plaza
    box(18, -16, 36, -6, 6, "plaster"),

    // Courtyard (site B) walls
    box(-14, -30, -12, -14, 4, "brick"),
    box(-30, -14, -16, -12, 3.5, "sandstone"),
    crate(-24, -20, 1.3),
    crate(-18, -27, 1.2),

    // Plaza (site A) walls
    box(12, 10, 14, 30, 4, "brick"),
    box(14, 8, 30, 10, 3.5, "plaster"),
    crate(22, 20, 1.4),
    crate(18, 24, 1.2),
    crate(26, 16, 1.2),

    // Centre: four blocks that make the crooked middle
    box(-8, -8, -2, -2, 6, "brick"),
    box(2, 2, 8, 8, 6, "plaster"),
    box(-2, -14, 4, -10, 4.5, "sandstone"),
    box(-14, 2, -10, 8, 4.5, "sandstone"),
    box(8, -6, 12, -2, 4, "brick"),
    box(-6, 12, -2, 16, 4, "brick"),
    crate(0, 0, 1.3),
    crate(-4, 20, 1.3),
    crate(6, -22, 1.3),
  ],
  barrels: [
    { x: -6.6, z: -20.6, color: 0x8a3b2a },
    { x: -5.6, z: -20.4, color: 0x3d5a32 },
    { x: 16.6, z: 26.4, color: 0x2f5d62 },
    { x: 3.6, z: 12.6, color: 0x8a3b2a },
  ],
  windows: [
    win(-30, 12, "px", 4.0), win(-30, 16, "px", 4.0),
    win(18, -12, "nx", 4.2), win(18, -8, "nx", 4.2),
    win(12, 16, "nx", 3.8), win(12, 22, "nx", 3.8),
    win(-8, 0, "px", 3.6), win(8, 0, "nx", 3.6),
    win(-14, -20, "pz", 3.4), win(-20, -14, "pz", 3.4),
  ],
  lamps: [
    { x: -20, y: 3.4, z: 2, post: false },
    { x: 22, y: 3.4, z: -20, post: false },
    { x: 0, y: 4.4, z: 10, post: true },
    { x: -6, y: 4, z: 26, post: true },
  ],
  sites: {
    A: siteDef(14, 10, 30, 30),
    B: siteDef(-30, -30, -14, -14),
  },
  plantSpots: {
    A: [{ x: 20, z: 28 }, { x: 26, z: 26 }, { x: 16, z: 16 }, { x: 28, z: 20 }],
    B: [{ x: -26, z: -24 }, { x: -20, z: -22 }, { x: -16, z: -18 }, { x: -28, z: -18 }],
  },
  postPlant: {
    A: [{ x: 26, z: 26 }, { x: 16, z: 24 }, { x: 28, z: 14 }, { x: 20, z: 18 }, { x: 24, z: 28 }, { x: 16, z: 12 }],
    B: [{ x: -22, z: -28 }, { x: -28, z: -20 }, { x: -16, z: -22 }, { x: -26, z: -28 }, { x: -20, z: -18 }, { x: -18, z: -24 }],
  },
  holds: [
    { site: "A", x: 24, z: 22, lx: 20, lz: 8 },
    { site: "A", x: 16, z: 14, lx: 24, lz: 2 },
    { site: "A", x: 22, z: 28, lx: 14, lz: 16 },
    { site: "B", x: -22, z: -26, lx: -22, lz: -6 },
    { site: "B", x: -18, z: -16, lx: -6, lz: -14 },
    { site: "B", x: -28, z: -22, lx: -26, lz: -4 },
    { site: "MID", x: 0, z: -12, lx: 0, lz: 8 },
    { site: "MID", x: 4, z: 6, lx: -6, lz: -18 },
  ],
  routes: {
    A: [
      [{ x: -20, z: 28 }, { x: -4, z: 28 }, { x: 10, z: 22 }, { x: 18, z: 18 }],
      [{ x: -14, z: 22 }, { x: -6, z: 14 }, { x: 0, z: 8 }, { x: 10, z: 12 }, { x: 16, z: 16 }],
    ],
    B: [
      [{ x: -24, z: 26 }, { x: -26, z: 14 }, { x: -24, z: 0 }, { x: -22, z: -12 }, { x: -22, z: -20 }],
      [{ x: -12, z: 22 }, { x: -6, z: 8 }, { x: -8, z: -4 }, { x: -20, z: -10 }, { x: -22, z: -20 }],
    ],
  },
  spawns: {
    attackers: spawns([[-24, 28], [-20, 30], [-16, 28], [-22, 32], [-18, 34], [-26, 30], [-14, 30], [-20, 26], [-12, 32], [-26, 34], [-16, 34], [-22, 24]]),
    defenders: spawns([[24, -28], [28, -30], [26, -24], [30, -26], [22, -32], [32, -32], [20, -26], [26, -34], [30, -22], [34, -28], [22, -24], [18, -30]]),
  },
  floors: [[-30, -30, -14, -14], [14, 10, 30, 30], [-6, -20, 6, 20]],
  awnings: [[-5.55, 14, 3.1, 0], [-29.55, 18, 3.1, 2]],
};
