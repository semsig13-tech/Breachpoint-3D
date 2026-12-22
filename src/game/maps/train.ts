/** Freight Line — horizontal layout: two boxcars form a wall across the middle with one gap,
 * attackers start in the west and defenders in the east, the sites are a north yard and a south yard. */
import { box, crate, perimeter, siteDef, type MapDef, type Pt } from "../mapkit";
import type { Face } from "../mapkit";

const spawns = (pts: [number, number][]): Pt[] => pts.map(([x, z]) => ({ x, z }));
const win = (x: number, z: number, face: Face, y: number) => ({ x, z, face, y });

export const train: MapDef = {
  id: "train",
  nameKey: "map.train",
  descKey: "map.train.desc",
  boxes: [
    ...perimeter("brick"),

    // Two boxcars across the middle, with a gap in the centre
    box(-18, -2.5, -4, 2.5, 2.8, "containerRed"),
    box(4, -2.5, 18, 2.5, 2.8, "containerBlue"),

    // Warehouses on the flanks of the yard
    box(-36, -20, -26, -8, 6, "concrete"),
    box(-36, 8, -26, 20, 6, "concrete"),
    box(26, -20, 36, -8, 6, "concrete"),
    box(26, 8, 36, 20, 6, "concrete"),

    // North yard (site A): two containers and crates
    box(-10, -30, -2, -26, 2.6, "containerGreen"),
    box(4, -30, 12, -26, 2.6, "containerRed"),
    crate(-6, -22, 1.3),
    crate(8, -22, 1.2),

    // South yard (site B): two containers and crates
    box(-10, 26, -2, 30, 2.6, "containerBlue"),
    box(4, 26, 12, 30, 2.6, "containerGreen"),
    crate(-6, 24, 1.3),
    crate(8, 24, 1.2),

    // Loose cover in the lanes
    crate(0, -12, 1.2),
    crate(0, 12, 1.2),
    crate(-14, -10, 1.2),
    crate(14, 10, 1.2),
  ],
  barrels: [
    { x: -14.6, z: -16.6, color: 0x2f5d62 },
    { x: -14.6, z: -15.6, color: 0x8a3b2a },
    { x: 14.6, z: 16.6, color: 0x3d5a32 },
    { x: 14.6, z: 15.6, color: 0x8a3b2a },
  ],
  windows: [
    win(-26, -14, "px", 4.2), win(-26, -10, "px", 4.2), win(-26, 12, "px", 4.2), win(-26, 16, "px", 4.2),
    win(26, -14, "nx", 4.2), win(26, -10, "nx", 4.2), win(26, 12, "nx", 4.2), win(26, 16, "nx", 4.2),
    win(-6, -26, "pz", 3.8), win(0, -26, "pz", 3.8), win(-6, 26, "nz", 3.8), win(0, 26, "nz", 3.8),
  ],
  lamps: [
    { x: 0, y: 4.2, z: -18, post: true },
    { x: 0, y: 4.2, z: 18, post: true },
    { x: -22, y: 4.2, z: 0, post: true },
    { x: 22, y: 4.2, z: 0, post: true },
  ],
  sites: {
    A: siteDef(-12, -34, 12, -20),
    B: siteDef(-12, 20, 12, 34),
  },
  plantSpots: {
    A: [{ x: -8, z: -32 }, { x: 0, z: -30 }, { x: 8, z: -32 }, { x: -4, z: -22 }],
    B: [{ x: -8, z: 32 }, { x: 0, z: 30 }, { x: 8, z: 32 }, { x: -4, z: 24 }],
  },
  postPlant: {
    A: [{ x: -2, z: -32 }, { x: 10, z: -24 }, { x: -10, z: -22 }, { x: 2, z: -22 }, { x: 10, z: -32 }, { x: -6, z: -32 }],
    B: [{ x: -2, z: 32 }, { x: 10, z: 24 }, { x: -10, z: 22 }, { x: 2, z: 22 }, { x: 10, z: 32 }, { x: -6, z: 32 }],
  },
  holds: [
    { site: "A", x: -6, z: -30, lx: 0, lz: -10 },
    { site: "A", x: 6, z: -24, lx: -4, lz: -10 },
    { site: "A", x: -10, z: -24, lx: 6, lz: -12 },
    { site: "B", x: -6, z: 30, lx: 0, lz: 10 },
    { site: "B", x: 6, z: 24, lx: -4, lz: 10 },
    { site: "B", x: -10, z: 22, lx: 6, lz: 12 },
    { site: "MID", x: 0, z: -8, lx: 0, lz: 8 },
    { site: "MID", x: 0, z: 8, lx: 0, lz: -8 },
  ],
  routes: {
    A: [
      [{ x: -22, z: -12 }, { x: -14, z: -16 }, { x: -6, z: -22 }, { x: 0, z: -28 }],
      [{ x: -22, z: -2 }, { x: 0, z: -2 }, { x: 0, z: -14 }, { x: -4, z: -26 }],
    ],
    B: [
      [{ x: -22, z: 12 }, { x: -12, z: 16 }, { x: 0, z: 22 }, { x: 2, z: 28 }],
      [{ x: -22, z: 2 }, { x: 0, z: 2 }, { x: 0, z: 14 }, { x: -2, z: 26 }],
    ],
  },
  spawns: {
    attackers: spawns([[-22, -6], [-22, -2], [-22, 2], [-22, 6], [-24, -10], [-24, 10], [-24, -4], [-24, 4], [-22, 0], [-20, -12], [-20, 12], [-24, -14]]),
    defenders: spawns([[22, -6], [22, -2], [22, 2], [22, 6], [24, -10], [24, 10], [26, -4], [26, 4], [22, 0], [20, -12], [20, 12], [24, -14]]),
  },
  floors: [[-12, -34, 12, -20], [-12, 20, 12, 34], [-4, -2.5, 4, 2.5]],
};
