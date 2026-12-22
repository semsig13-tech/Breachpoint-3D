/** Sandstone Yard — the classic two-site yard: long A, B tunnel, mid doors. */
import { box, crate, perimeter, siteDef, type MapDef, type Pt } from "../mapkit";

const spawns = (pts: [number, number][]): Pt[] => pts.map(([x, z]) => ({ x, z }));

export const dust: MapDef = {
  id: "dust",
  nameKey: "map.dust",
  descKey: "map.dust.desc",
  boxes: [
    ...perimeter("sandstone"),

    // Outer buildings along the lanes
    box(-38, -6, -31, 18, 7, "brick"),
    box(33, -6, 38, 18, 6.6, "plaster"),

    // West block (B tunnel <-> mid), split by the hallway z 8..12
    box(-23, -6, -6, 8, 6, "sandstone"),
    box(-23, 12, -6, 18, 6, "plaster"),
    // East block (mid <-> A long), split by the passage z -2..2
    box(6, -6, 23, -2, 5.6, "plaster"),
    box(6, 2, 23, 18, 6.2, "sandstone"),

    // Roofs: hallway and B tunnel
    box(-23, 8, -6, 12, 0.4, "roof", 3.3),
    box(-31, -2, -23, 14, 0.5, "roof", 3.7),
    // Tunnel pillars
    box(-31, -2.4, -30.4, -1.8, 3.7, "concrete"),
    box(-23.6, -2.4, -23, -1.8, 3.7, "concrete"),
    box(-31, 13.8, -30.4, 14.4, 3.7, "concrete"),
    box(-23.6, 13.8, -23, 14.4, 3.7, "concrete"),
    // Passage beam
    box(6, -2, 7, 2, 1.0, "trim", 4),

    // Site entrance walls (cross street)
    box(-38, -11, -31, -10, 6, "brick"),
    box(-19, -11, -15, -10, 4.4, "sandstone"),
    box(33, -11, 38, -10, 6, "plaster"),
    box(15, -11, 22, -10, 4.4, "plaster"),

    // Mid-to-CT buildings and arch
    box(-12, -18, -3, -10, 5.5, "plaster"),
    box(3, -18, 12, -10, 5.5, "sandstone"),
    box(-3, -15, 3, -14, 1.2, "trim", 3.8),

    // CT spawn walls + arches to the sites
    box(-11, -36, -10, -24, 5, "sandstone"),
    box(10, -36, 11, -24, 5, "sandstone"),
    box(-11, -24, -10, -18, 1.1, "trim", 3.9),
    box(10, -24, 11, -18, 1.1, "trim", 3.9),

    // Mid doors (wallbangable)
    box(-6, 5.7, -1.6, 6.1, 3.4, "door"),
    box(1.6, 5.7, 6, 6.1, 3.4, "door"),
    box(-6, 5.6, 6, 6.2, 0.7, "trim", 3.4),

    // Attacker spawn
    box(-3, 21, 3, 21.9, 1.3, "sandbag"),
    box(-38, 22, -33, 36, 6, "plaster"),
    box(33, 24, 38, 36, 6, "brick"),
    crate(-16, 23.5, 1.3),
    crate(-14.7, 23.5, 1.1),
    crate(-16, 23.5, 1.0, 1.3),
    crate(14.5, 24, 1.3),
    box(-24, 28, -18, 30.6, 2.6, "containerBlue"),
    box(18, 29, 24, 31.6, 2.6, "containerGreen"),

    // A long
    box(30, 4, 32.9, 10.4, 2.6, "containerRed"),
    crate(24.2, -0.6, 1.3),
    crate(24.2, 0.7, 1.1),
    box(23, 12, 26.2, 12.8, 1.15, "sandbag"),

    // Mid cover
    crate(-4.7, 15, 1.3),
    crate(4.9, -3.2, 1.3),
    crate(4.9, -1.8, 1.1),

    // B tunnel cover
    crate(-30.2, 4.5, 1.2),

    // B site
    box(-38, -36, -30, -31, 0.45, "concrete"),
    crate(-24, -23.6, 1.4),
    crate(-22.65, -23.6, 1.15),
    crate(-24, -22.25, 1.15),
    crate(-24, -23.6, 1.0, 1.4),
    box(-36.4, -28.5, -33.8, -20.5, 2.6, "containerRed"),
    crate(-19, -29.4, 1.5),
    crate(-19, -28, 1.1),
    box(-30, -16.2, -26.4, -15.4, 1.1, "sandbag"),
    box(-17.4, -34.2, -14.4, -33.2, 1.2, "concrete"),

    // A site
    box(31, -36, 38, -31, 0.45, "concrete"),
    box(30.6, -28.5, 33.2, -21.5, 2.6, "containerGreen"),
    crate(24, -23.6, 1.4),
    crate(25.35, -23.6, 1.15),
    crate(24, -22.25, 1.15),
    crate(24, -23.6, 1.0, 1.4),
    crate(18, -29.4, 1.5),
    crate(19.5, -29.4, 1.2),
    box(15, -19.8, 18.6, -19, 1.1, "sandbag"),
    box(25.6, -14.4, 28, -13.6, 1.15, "concrete"),

    // CT spawn props
    crate(-7.2, -33.2, 1.2),
    crate(7.6, -26.5, 1.2),
    box(-3, -36, 3, -34.3, 2.4, "containerBlue"),
  ],
  barrels: [
    { x: -5.35, z: 1.2, color: 0x8a3b2a },
    { x: -5.35, z: 2.1, color: 0x2f5d62 },
    { x: -32.8, z: -13.2, color: 0x8a3b2a },
    { x: -31.9, z: -13.9, color: 0x3d5a32 },
    { x: 35.2, z: -14, color: 0x2f5d62 },
    { x: 35.2, z: -15.2, color: 0x8a3b2a },
    { x: -9, z: -26, color: 0x3d5a32 },
    { x: 26.5, z: 19, color: 0x8a3b2a },
  ],
  windows: [
    ...[-3.5, 1.5, 14.8].map((z) => ({ x: -6, z, face: "px" as const, y: 3.7 })),
    ...[-4, 8, 12.5].map((z) => ({ x: 6, z, face: "nx" as const, y: 3.8 })),
    ...[-3, 3, 9, 15].map((z) => ({ x: -31, z, face: "px" as const, y: 4.9 })),
    ...[-3, 3, 9, 15].map((z) => ({ x: 33, z, face: "nx" as const, y: 4.4 })),
    ...[25, 29, 33].map((z) => ({ x: -33, z, face: "px" as const, y: 4 })),
    ...[27, 31].map((z) => ({ x: 33, z, face: "nx" as const, y: 4 })),
    ...[-9.5, -5.5, 5.5, 9.5].map((x) => ({ x, z: -10, face: "pz" as const, y: 3.6 })),
    ...[-19, -12, 12, 19].map((x) => ({ x, z: 18, face: "pz" as const, y: 4 })),
    ...[-28, -14, 14, 28].map((x) => ({ x, z: -36, face: "pz" as const, y: 5.4 })),
  ],
  lamps: [
    { x: -27, y: 3.5, z: 2, post: false },
    { x: -27, y: 3.5, z: 11, post: false },
    { x: -14.5, y: 3.1, z: 10, post: false },
    { x: -12.6, y: 4, z: -31, post: true },
    { x: 12.6, y: 4, z: -31, post: true },
    { x: 0, y: 4.45, z: 5.2, post: false },
    { x: 27.5, y: 4.2, z: 19.5, post: true },
  ],
  sites: {
    A: siteDef(18, -29.5, 30, -16.5),
    B: siteDef(-30, -29.5, -18, -16.5),
  },
  plantSpots: {
    A: [{ x: 22, z: -22 }, { x: 26.8, z: -25.5 }, { x: 21.5, z: -26 }, { x: 24.5, z: -18.5 }],
    B: [{ x: -22, z: -21 }, { x: -26.8, z: -25.5 }, { x: -21.5, z: -26 }, { x: -25, z: -19 }],
  },
  postPlant: {
    A: [{ x: 20, z: -31 }, { x: 29, z: -18 }, { x: 27, z: -8.5 }, { x: 13.5, z: -22 }, { x: 29, z: -30 }, { x: 16, z: -17 }],
    B: [{ x: -20, z: -31 }, { x: -29, z: -18 }, { x: -27, z: -8.5 }, { x: -13.5, z: -22 }, { x: -32, z: -30 }, { x: -16, z: -16 }],
  },
  holds: [
    { site: "A", x: 28.6, z: -30, lx: 27, lz: -10 },
    { site: "A", x: 14, z: -23, lx: 13.5, lz: -9 },
    { site: "B", x: -28.5, z: -30, lx: -26, lz: -10 },
    { site: "B", x: -14, z: -22, lx: -13.5, lz: -9 },
    { site: "MID", x: 0.6, z: -16.5, lx: 0, lz: 6 },
    { site: "A", x: 29.5, z: -15.5, lx: 27.5, lz: -2 },
    { site: "B", x: -32.6, z: -16.5, lx: -27, lz: -2 },
    { site: "MID", x: -2, z: -7.6, lx: 0, lz: 10 },
    { site: "A", x: 17, z: -31, lx: 23, lz: -12 },
    { site: "B", x: -17, z: -31, lx: -24, lz: -12 },
    { site: "A", x: 21, z: -15, lx: 13, lz: -8 },
    { site: "B", x: -22, z: -13.5, lx: -13, lz: -8 },
  ],
  routes: {
    A: [
      [{ x: 28, z: 16 }, { x: 27.5, z: 2 }, { x: 27, z: -8.5 }],
      [{ x: 0, z: 13 }, { x: 0, z: 0 }, { x: 14, z: 0 }, { x: 26, z: -3 }, { x: 25, z: -11 }],
      [{ x: 0, z: 13 }, { x: 0, z: -8 }, { x: 13.5, z: -8.5 }, { x: 13.5, z: -19 }],
    ],
    B: [
      [{ x: -27, z: 16 }, { x: -27, z: 0 }, { x: -27, z: -8.5 }],
      [{ x: 0, z: 12 }, { x: -5, z: 10 }, { x: -16, z: 10 }, { x: -27, z: 8 }, { x: -27, z: -8.5 }],
      [{ x: 0, z: 13 }, { x: 0, z: -8 }, { x: -13.5, z: -8.5 }, { x: -13.5, z: -19 }],
    ],
  },
  spawns: {
    attackers: spawns([[-2, 29], [2, 29], [-6, 29.5], [6, 29.5], [0, 32], [-10, 30], [10, 30], [-4, 32.5], [4, 32.5], [-8, 33], [8, 33], [0, 26.5]]),
    defenders: spawns([[-2, -29], [2, -29], [-5.5, -29.5], [5.5, -29.5], [0, -31.5], [-8, -30], [8, -30], [-4, -32], [4, -32], [-7.5, -27], [4.5, -25.5], [0, -26]]),
  },
  floors: [[-31, -6, -23, 18], [-4, -18, 4, 21], [-38, -10, -4, -6], [4, -10, 38, -6], [-23, 8, -4, 12]],
  signs: [
    { text: "A", x: 37.98, y: 3.6, z: -23, ry: -Math.PI / 2, size: 4 },
    { text: "B", x: -37.98, y: 3.6, z: -23, ry: Math.PI / 2, size: 4 },
    { text: "A", x: 24, y: 3, z: 18.02, ry: 0, size: 2.4 },
    { text: "B", x: -16, y: 2.8, z: 18.02, ry: 0, size: 2.4 },
    { text: "A →", x: 5.94, y: 2.2, z: 3.6, ry: -Math.PI / 2, size: 2 },
    { text: "← B", x: -5.98, y: 2.2, z: 14, ry: Math.PI / 2, size: 2 },
  ],
  awnings: [[-5.55, 4.0, 2.75, 0], [32.55, 9, 3.2, 1], [-30.55, 16, 2.9, 2]],
};
