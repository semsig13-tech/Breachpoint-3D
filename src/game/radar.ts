import type { Collider } from "./collision";
import { BOUNDS, type MapDef } from "./map";
import type { Team } from "./types";

export interface RadarDot {
  x: number;
  z: number;
  yaw: number;
  team: Team;
  kind: "self" | "ally" | "enemy" | "dead";
  bomb: boolean;
}

const PPM = 6;

export class Radar {
  private base: HTMLCanvasElement;

  constructor(colliders: Collider[], private map: MapDef) {
    const w = (BOUNDS.maxX - BOUNDS.minX + 2) * PPM;
    const h = (BOUNDS.maxZ - BOUNDS.minZ + 2) * PPM;
    this.base = document.createElement("canvas");
    this.base.width = w;
    this.base.height = h;
    const ctx = this.base.getContext("2d")!;
    ctx.fillStyle = "rgba(58,66,72,0.92)";
    ctx.fillRect(PPM, PPM, w - PPM * 2, h - PPM * 2);
    for (const s of Object.values(this.map.sites)) {
      ctx.fillStyle = "rgba(224,87,47,0.22)";
      ctx.fillRect((s.x1 - BOUNDS.minX + 1) * PPM, (s.z1 - BOUNDS.minZ + 1) * PPM, (s.x2 - s.x1) * PPM, (s.z2 - s.z1) * PPM);
    }
    const sorted = [...colliders].sort((a, b) => a.maxY - b.maxY);
    for (const c of sorted) {
      if (c.minY > 1.7) continue;
      ctx.fillStyle = c.maxY > 3 ? "rgba(190,196,202,0.95)" : c.maxY > 0.6 ? "rgba(150,140,122,0.9)" : "rgba(100,100,96,0.7)";
      ctx.fillRect((c.minX - BOUNDS.minX + 1) * PPM, (c.minZ - BOUNDS.minZ + 1) * PPM, (c.maxX - c.minX) * PPM, (c.maxZ - c.minZ) * PPM);
    }
  }

  draw(canvas: HTMLCanvasElement, x: number, z: number, yaw: number, dots: RadarDot[], bomb: { x: number; z: number; planted: boolean } | null, time: number) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = canvas.width;
    const scale = size / 46; // pixels per meter
    const half = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(8,12,16,0.9)";
    ctx.fillRect(0, 0, size, size);
    ctx.translate(half, half);
    ctx.rotate(yaw);
    ctx.scale(scale, scale);
    ctx.translate(-x, -z);
    ctx.drawImage(this.base, BOUNDS.minX - 1, BOUNDS.minZ - 1, this.base.width / PPM, this.base.height / PPM);

    const label = (text: string, lx: number, lz: number, color: string, fs: number) => {
      // keep labels on the radar edge when off-screen
      let dx = lx - x, dz = lz - z;
      const d = Math.hypot(dx, dz);
      const max = 20;
      if (d > max) {
        dx *= max / d;
        dz *= max / d;
      }
      ctx.save();
      ctx.translate(x + dx, z + dz);
      ctx.rotate(-yaw);
      ctx.fillStyle = color;
      ctx.font = `700 ${fs}px Rajdhani, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.lineWidth = 0.5;
      ctx.strokeText(text, 0, 0);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    label("A", this.map.sites.A.x, this.map.sites.A.z, "#ff9b6b", 4.6);
    label("B", this.map.sites.B.x, this.map.sites.B.z, "#ff9b6b", 4.6);

    for (const d of dots) {
      ctx.save();
      ctx.translate(d.x, d.z);
      ctx.rotate(-d.yaw);
      const color = d.kind === "enemy" ? "#ff4d4d" : d.team === "attackers" ? "#ffb020" : "#45c4ff";
      if (d.kind === "dead") {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 0.35;
        ctx.beginPath();
        ctx.moveTo(-0.7, -0.7);
        ctx.lineTo(0.7, 0.7);
        ctx.moveTo(0.7, -0.7);
        ctx.lineTo(-0.7, 0.7);
        ctx.stroke();
      } else {
        ctx.fillStyle = d.kind === "self" ? "#ffffff" : color;
        ctx.strokeStyle = "rgba(0,0,0,0.8)";
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(0, -1.6);
        ctx.lineTo(1, 0.9);
        ctx.lineTo(0, 0.4);
        ctx.lineTo(-1, 0.9);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        if (d.bomb) {
          ctx.fillStyle = "#ff5a1f";
          ctx.fillRect(-0.5, 0.9, 1, 0.8);
        }
      }
      ctx.restore();
    }
    if (bomb && (!bomb.planted || Math.floor(time * 3) % 2 === 0)) label("◆", bomb.x, bomb.z, "#ff5a1f", 3.6);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
