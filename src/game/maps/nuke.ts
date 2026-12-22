/** Reactor Core — vertical layout: attackers start south-east, the defenders north-west,
 * the north-east hall is one site and the south-west hall the other, with a reactor block in the middle. */
import { box, crate, perimeter, siteDef, type MapDef, type Pt } from "../mapkit";
import type { Face } from "../mapkit";

const spawns = (pts: [number, number][]): Pt[] => pts.map(([x, z]) => ({ x, z }));
const win = (x: number, z: number, face: Face, y: number) => ({ x, z, face, y });

export const nuke: MapDef = {
  id: "nuke",
  nameKey: "map.nuke",
  descKey: "map.nuke.desc",
  boxes: [
    ...perimeter("concrete", 7),

    // Reactor block in the middle of the facility
    box(-7, -7, 7, 7, 6, "concrete"),

    // Ramps between the centre and the outer halls
    box(-22, -14, -10, -8, 5, "concrete"),
    box(10, 8, 22, 14, 5, "concrete"),

    // South-west block between the attackers' route and the cooling hall
    box(-14, 16, -6, 24, 4.5, "concrete"),
    // Block next to the north-east hall
    box(6, -24, 13, -16, 4.5, "concrete"),

    // North-east hall (site A): west wall and south wall
    box(12, -22, 14, -10, 4, "concrete"),
    box(14, -22, 34, -20, 3, "concrete"),
    crate(22, -30, 1.3),
    crate(28, -26, 1.2),
    crate(18, -28, 1.2),

    // South-west hall (site B): east wall and north wall
    box(-14, 14, -12, 30, 4, "concrete"),
    box(-34, 12, -16, 14, 2.5, "concrete"),
    crate(-24, 24, 1.3),
    crate(-30, 30, 1.2),
    crate(-20, 30, 1.2),

    // Lane cover
    crate(0, -18, 1.3),
    crate(0, 18, 1.3),
    crate(-18, 0, 1.3),
    crate(18, 0, 1.3),
  ],
  barrels: [
    { x: 24.6, z: -33.4, color: 0x8a3b2a },
    { x: 25.6, z: -33.2, color: 0x2f5d62 },
    { x: -28.6, z: 18.2, color: 0x3d5a32 },
    { x: -27.6, z: 18.4, color: 0x8a3b2a },
  ],
  windows: [
    win(-34, -26, "px", 4.6), win(-34, -20, "px", 4.6), win(-34, -14, "px", 4.6),
    win(34, 20, "nx", 4.6), win(34, 26, "nx", 4.6), win(34, 14, "nx", 4.6),
    win(-6, -36, "pz", 4.2), win(0, -36, "pz", 4.2), win(6, -36, "pz", 4.2),
    win(-6, 36, "nz", 4.2), win(0, 36, "nz", 4.2), win(6, 36, "nz", 4.2),
  ],
  lamps: [
    { x: 0, y: 4.2, z: -12, post: false },
    { x: 0, y: 4.2, z: 12, post: false },
    { x: -16, y: 3.6, z: -18, post: false },
    { x: 16, y: 3.6, z: 18, post: false },
    { x: 24, y: 3.6, z: -10, post: false },
    { x: -24, y: 3.6, z: 10, post: false },
  ],
  sites: {
    A: siteDef(14, -36, 34, -22),
    B: siteDef(-34, 14, -14, 34),
  },
  plantSpots: {
    A: [{ x: 18, z: -32 }, { x: 24, z: -24 }, { x: 32, z: -30 }, { x: 20, z: -26 }],
    B: [{ x: -18, z: 28 }, { x: -24, z: 18 }, { x: -30, z: 28 }, { x: -16, z: 22 }],
  },
  postPlant: {
    A: [{ x: 30, z: -34 }, { x: 16, z: -26 }, { x: 26, z: -18 }, { x: 32, z: -24 }, { x: 20, z: -34 }, { x: 16, z: -30 }],
    B: [{ x: -32, z: 26 }, { x: -18, z: 30 }, { x: -26, z: 20 }, { x: -32, z: 20 }, { x: -22, z: 28 }, { x: -16, z: 18 }],
  },
  holds: [
    { site: "A", x: 24, z: -30, lx: 22, lz: -10 },
    { site: "A", x: 16, z: -18, lx: 20, lz: -4 },
    { site: "A", x: 30, z: -18, lx: 26, lz: -12 },
    { site: "B", x: -24, z: 28, lx: -22, lz: 10 },
    { site: "B", x: -28, z: 20, lx: -18, lz: 8 },
    { site: "B", x: -16, z: 30, lx: -16, lz: 18 },
    { site: "MID", x: -2, z: -12, lx: 0, lz: 8 },
    { site: "MID", x: 2, z: 10, lx: 0, lz: -10 },
  ],
  routes: {
    A: [
      [{ x: 28, z: 20 }, { x: 30, z: 4 }, { x: 26, z: -10 }, { x: 24, z: -20 }],
      [{ x: 20, z: 22 }, { x: 10, z: 12 }, { x: 0, z: 2 }, { x: 4, z: -10 }, { x: 14, z: -18 }],
    ],
    B: [
      [{ x: 20, z: 30 }, { x: 2, z: 28 }, { x: -10, z: 26 }, { x: -22, z: 24 }],
      [{ x: 16, z: 20 }, { x: 4, z: 12 }, { x: -6, z: 10 }, { x: -18, z: 18 }],
    ],
  },
  spawns: {
    attackers: spawns([[28, 26], [32, 30], [26, 30], [30, 24], [24, 32], [32, 22], [22, 26], [28, 32], [34, 28], [20, 30], [26, 22], [30, 34]]),
    defenders: spawns([[-28, -28], [-32, -30], [-26, -32], [-30, -24], [-24, -26], [-32, -26], [-22, -30], [-28, -34], [-34, -28], [-20, -28], [-26, -22], [-30, -34]]),
  },
  floors: [[-7, -7, 7, 7], [14, -36, 34, -22], [-34, 14, -14, 34]],
};
