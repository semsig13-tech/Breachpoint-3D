/** Brick Arena — ring layout: a square block ring with four gaps stands in the middle of an open arena.
 * Attackers start in the north-west corner, defenders in the south-west, the sites sit east, north-east and south-east. */
import { block, box, perimeter, siteDef, type MapDef, type Pt } from "../mapkit";

const spawns = (pts: [number, number][]): Pt[] => pts.map(([x, z]) => ({ x, z }));

export const lego: MapDef = {
  id: "lego",
  nameKey: "map.lego",
  descKey: "map.lego.desc",
  boxes: [
    ...perimeter("legoBlue", 7),

    // Ring around the centre, with a gap on each side
    box(-12, -12, -4, -10, 3, "legoBlue"),
    box(4, -12, 12, -10, 3, "legoBlue"),
    box(10, -12, 12, -4, 3, "legoRed"),
    box(10, 4, 12, 12, 3, "legoRed"),
    box(4, 10, 12, 12, 3, "legoYellow"),
    box(-12, 10, -4, 12, 3, "legoYellow"),
    box(-12, 4, -10, 12, 3, "legoGreen"),
    box(-12, -12, -10, -4, 3, "legoGreen"),

    // Site east-south (A): low walls and a tower
    box(26, 22, 28, 34, 2.4, "legoRed"),
    box(26, 20, 34, 22, 2, "legoGreen"),
    block(30, 26, 2, 2.2, "legoBlue"),

    // Site north-east (B): low walls and a tower
    box(26, -34, 28, -22, 2.4, "legoYellow"),
    box(26, -22, 34, -20, 2, "legoBlue"),
    block(30, -26, 2, 2.2, "legoRed"),

    // Open-field towers on the diagonal
    box(-2, -24, 2, -20, 2, "legoRed"),
    box(20, 0, 24, 4, 2, "legoGreen"),
    box(-24, 0, -20, 4, 2, "legoYellow"),
    box(-2, 20, 2, 24, 2, "legoBlue"),

    // Defenders' cover in the south-west
    box(-30, 14, -24, 18, 2.5, "legoRed"),
    block(-22, 26, 1.6, 1.6, "legoGreen"),
    block(-14, 30, 1.6, 1.6, "legoYellow"),

    // Loose bricks
    block(8, -20, 1.3, 1.3, "legoYellow"),
    block(-8, 20, 1.3, 1.3, "legoBlue"),
    block(20, -10, 1.2, 1.2, "legoGreen"),
    block(-20, 10, 1.2, 1.2, "legoRed"),
  ],
  barrels: [],
  windows: [],
  lamps: [
    { x: 0, y: 4.2, z: -28, post: true },
    { x: 0, y: 4.2, z: 28, post: true },
    { x: -28, y: 4.2, z: 0, post: true },
    { x: 28, y: 4.2, z: 0, post: true },
  ],
  sites: {
    A: siteDef(20, 18, 36, 36),
    B: siteDef(20, -36, 36, -18),
  },
  plantSpots: {
    A: [{ x: 22, z: 30 }, { x: 32, z: 30 }, { x: 24, z: 24 }, { x: 34, z: 24 }],
    B: [{ x: 22, z: -30 }, { x: 32, z: -30 }, { x: 24, z: -24 }, { x: 34, z: -24 }],
  },
  postPlant: {
    A: [{ x: 33, z: 33 }, { x: 22, z: 34 }, { x: 30, z: 17 }, { x: 22, z: 20 }, { x: 30, z: 32 }, { x: 35, z: 28 }],
    B: [{ x: 33, z: -33 }, { x: 22, z: -34 }, { x: 30, z: -17 }, { x: 22, z: -20 }, { x: 30, z: -32 }, { x: 35, z: -28 }],
  },
  holds: [
    { site: "A", x: 18, z: 26, lx: 14, lz: 6 },
    { site: "A", x: 30, z: 16, lx: 26, lz: 4 },
    { site: "A", x: 34, z: 32, lx: 20, lz: 26 },
    { site: "B", x: 18, z: -26, lx: 14, lz: -6 },
    { site: "B", x: 30, z: -16, lx: 26, lz: -4 },
    { site: "B", x: 34, z: -32, lx: 20, lz: -26 },
    { site: "MID", x: 0, z: -18, lx: 0, lz: 6 },
    { site: "MID", x: -18, z: 0, lx: 10, lz: 0 },
  ],
  routes: {
    A: [
      [{ x: -24, z: -24 }, { x: -8, z: -6 }, { x: 0, z: 0 }, { x: 14, z: 10 }, { x: 22, z: 22 }],
      [{ x: -20, z: 26 }, { x: 0, z: 30 }, { x: 16, z: 30 }, { x: 22, z: 26 }],
    ],
    B: [
      [{ x: -24, z: -28 }, { x: 0, z: -30 }, { x: 16, z: -28 }, { x: 22, z: -26 }],
      [{ x: -26, z: -18 }, { x: -14, z: -2 }, { x: 0, z: -6 }, { x: 14, z: -10 }, { x: 22, z: -24 }],
    ],
  },
  spawns: {
    attackers: spawns([[-30, -30], [-26, -28], [-28, -24], [-24, -30], [-32, -26], [-22, -26], [-30, -22], [-26, -34], [-20, -32], [-34, -30], [-18, -28], [-28, -34]]),
    defenders: spawns([[-30, 28], [-26, 30], [-28, 24], [-24, 26], [-32, 30], [-22, 28], [-30, 20], [-26, 34], [-20, 32], [-34, 26], [-18, 30], [-28, 34]]),
  },
  floors: [[-12, -12, 12, 12], [20, 18, 36, 36], [20, -36, 36, -18]],
};
