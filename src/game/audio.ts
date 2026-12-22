/** All sounds are synthesized at runtime; no assets needed. */
import { angleDiff, clamp, yawTo } from "./math";

export type SoundName =
  | "pistol" | "heavy" | "smg" | "rifle" | "sniper" | "knife" | "reload" | "dry" | "switch" | "zoom"
  | "step" | "jump" | "land" | "hit" | "headshot" | "hurt" | "beep" | "plant" | "defuse" | "explosion"
  | "impact" | "ricochet" | "bounce" | "win" | "lose" | "ui" | "pickup" | "go";

export interface Listener {
  x: number;
  z: number;
  yaw: number;
}

type Gen = (sr: number, data: Float32Array) => void;

const noise = () => Math.random() * 2 - 1;

function gunshot(decay: number, thumpHz: number, thumpDecay: number, lp: number, gain: number, tail = 0): Gen {
  return (sr, d) => {
    let y = 0, y2 = 0, phase = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      y += lp * (noise() - y);
      y2 += 0.08 * (noise() - y2);
      phase += (2 * Math.PI * (thumpHz * Math.exp(-t * 9) + 40)) / sr;
      const crack = y * Math.exp(-t * decay) * 1.6;
      const thump = Math.sin(phase) * Math.exp(-t * thumpDecay);
      const echo = tail ? y2 * Math.exp(-t * 3.5) * tail * Math.min(1, t * 20) * 2.5 : 0;
      d[i] = clamp((crack + thump * 0.9 + echo) * gain, -1, 1);
    }
  };
}

function clicks(times: number[], gain: number): Gen {
  return (sr, d) => {
    for (const at of times) {
      const s = Math.floor(at * sr);
      let y = 0;
      for (let i = 0; i < sr * 0.04 && s + i < d.length; i++) {
        const t = i / sr;
        y += 0.5 * (noise() - y);
        d[s + i] += (y * 0.8 + Math.sin(2 * Math.PI * 2100 * t) * 0.3) * Math.exp(-t * 130) * gain;
      }
    }
  };
}

function tones(notes: [number, number, number][], gain: number, square = false): Gen {
  return (sr, d) => {
    for (const [freq, start, len] of notes) {
      const s = Math.floor(start * sr);
      for (let i = 0; i < len * sr && s + i < d.length; i++) {
        const t = i / sr;
        let v = Math.sin(2 * Math.PI * freq * t);
        if (square) v = Math.sign(v) * 0.4;
        const env = Math.min(1, t * 200) * Math.max(0, 1 - t / len);
        d[s + i] += v * env * gain;
      }
    }
  };
}

function burst(decay: number, lp: number, gain: number, attack = 400): Gen {
  return (sr, d) => {
    let y = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      y += lp * (noise() - y);
      d[i] = y * Math.exp(-t * decay) * Math.min(1, t * attack) * gain;
    }
  };
}

const DEFS: Record<SoundName, [number, Gen]> = {
  pistol: [0.3, gunshot(34, 190, 26, 0.55, 0.75, 0.15)],
  heavy: [0.55, gunshot(18, 150, 13, 0.45, 0.95, 0.35)],
  smg: [0.2, gunshot(42, 210, 32, 0.65, 0.62, 0.1)],
  rifle: [0.45, gunshot(24, 170, 18, 0.5, 0.85, 0.28)],
  sniper: [1.4, gunshot(9, 120, 7, 0.38, 1.1, 0.7)],
  knife: [0.18, burst(18, 0.25, 0.9, 40)],
  reload: [1.1, clicks([0.05, 0.12, 0.62, 0.68, 0.95], 0.55)],
  dry: [0.08, clicks([0.0], 0.45)],
  switch: [0.22, clicks([0.02, 0.13], 0.3)],
  zoom: [0.08, clicks([0.0], 0.22)],
  step: [0.12, burst(46, 0.09, 1.3)],
  jump: [0.15, burst(30, 0.12, 0.8, 80)],
  land: [0.22, burst(24, 0.07, 1.6)],
  hit: [0.07, tones([[1500, 0, 0.05]], 0.4, true)],
  headshot: [0.35, tones([[2350, 0, 0.3], [3520, 0, 0.18]], 0.28)],
  hurt: [0.22, gunshot(30, 110, 16, 0.08, 0.7)],
  beep: [0.1, tones([[1250, 0, 0.08]], 0.45, true)],
  plant: [0.6, tones([[700, 0, 0.08], [700, 0.18, 0.08], [1050, 0.36, 0.18]], 0.35, true)],
  defuse: [0.5, tones([[520, 0, 0.1], [660, 0.14, 0.1], [520, 0.28, 0.1]], 0.3, true)],
  explosion: [2.8, gunshot(2.2, 70, 2.0, 0.09, 2.4, 1.0)],
  impact: [0.09, burst(60, 0.35, 0.8)],
  ricochet: [0.35, (sr, d) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (2600 - t * 4200)) / sr;
      d[i] = Math.sin(ph) * Math.exp(-t * 11) * 0.22 + noise() * Math.exp(-t * 80) * 0.25;
    }
  }],
  bounce: [0.12, tones([[980, 0, 0.09], [1630, 0, 0.05]], 0.3)],
  win: [1.2, tones([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.6]], 0.3)],
  lose: [1.2, tones([[392, 0, 0.3], [330, 0.28, 0.3], [262, 0.56, 0.6]], 0.34)],
  ui: [0.08, tones([[880, 0, 0.06]], 0.2)],
  pickup: [0.25, tones([[660, 0, 0.08], [990, 0.09, 0.12]], 0.3)],
  go: [0.45, tones([[660, 0, 0.1], [990, 0.12, 0.28]], 0.3, true)],
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private voices = 0;
  volume = 0.7;
  announcer = true;

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    } catch {
      return;
    }
    const comp = this.ctx.createDynamicsCompressor();
    comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(comp);
    const sr = this.ctx.sampleRate;
    for (const [name, [dur, gen]] of Object.entries(DEFS) as [SoundName, [number, Gen]][]) {
      const buf = this.ctx.createBuffer(1, Math.ceil(sr * dur), sr);
      gen(sr, buf.getChannelData(0));
      this.buffers.set(name, buf);
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  play(name: SoundName, volume = 1, pan = 0, rate = 1, lowpass?: number) {
    const ctx = this.ctx;
    const buf = this.buffers.get(name);
    if (!ctx || !buf || !this.master || this.voices > 44 || volume < 0.015) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    let node: AudioNode = src;
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lowpass;
      node.connect(f);
      node = f;
    }
    node.connect(gain);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      gain.connect(p);
      p.connect(this.master);
    } else gain.connect(this.master);
    this.voices++;
    src.onended = () => this.voices--;
    src.start();
  }

  playAt(name: SoundName, x: number, z: number, listeners: Listener[], volume = 1) {
    if (!listeners.length) return;
    let best = listeners[0];
    let bd = Infinity;
    for (const l of listeners) {
      const d = Math.hypot(x - l.x, z - l.z);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    const atten = 1 / (1 + bd * 0.06 + bd * bd * 0.0022);
    const rel = angleDiff(yawTo(x - best.x, z - best.z), best.yaw);
    const pan = -Math.sin(rel) * Math.min(1, bd / 4) * 0.85;
    this.play(name, volume * atten, pan, 0.94 + Math.random() * 0.12, bd > 16 ? 3200 : undefined);
  }

  say(text: string, lang: "en" | "ru" = "en") {
    if (!this.announcer || this.volume <= 0.01) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const tag = lang === "ru" ? "ru" : "en";
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(tag));
      // an English voice reading Russian is unintelligible, so stay quiet instead
      if (lang === "ru" && !voice && synth.getVoices().length) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.08;
      u.pitch = 0.65;
      u.volume = Math.min(1, this.volume);
      u.lang = lang === "ru" ? "ru-RU" : "en-US";
      if (voice) u.voice = voice;
      synth.speak(u);
    } catch {
      /* speech not available */
    }
  }

  dispose() {
    try {
      window.speechSynthesis?.cancel();
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}
