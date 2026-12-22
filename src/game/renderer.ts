import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Quality, Rect } from "./types";

export interface ViewDesc {
  camera: THREE.PerspectiveCamera;
  rect: Rect;
  vmScene: THREE.Scene | null;
  vmCamera: THREE.PerspectiveCamera | null;
}

class ViewsPass extends Pass {
  constructor(private draw: (target: THREE.WebGLRenderTarget | null) => void) {
    super();
    this.needsSwap = false;
  }

  render(_renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.draw(this.renderToScreen ? null : read);
  }
}

/** Renders one or two player views (split screen), viewmodels on top, then bloom. */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private scene: THREE.Scene | null = null;
  private views: ViewDesc[] = [];
  width = 1;
  height = 1;
  private quality: Quality;
  private scale = 1;
  private slow = 0;
  private frameAvg = 1 / 60;

  constructor(private container: HTMLElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.touchAction = "none";
    container.appendChild(el);
    this.resize();
  }

  get canvas() {
    return this.renderer.domElement;
  }

  private pixelRatio() {
    const cap = this.quality === "high" ? 1.5 : this.quality === "medium" ? 1.25 : 1;
    return Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap) * this.scale);
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.scale = 1;
    this.disposeComposer();
    this.resize();
  }

  private disposeComposer() {
    if (!this.composer) return;
    for (const p of this.composer.passes) p.dispose?.();
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.composer = null;
  }

  resize() {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.width, this.height, false);
    if (this.quality === "high") {
      if (!this.composer) {
        const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
        this.composer = new EffectComposer(this.renderer, rt);
        this.composer.addPass(new ViewsPass((t) => this.drawViews(t)));
        this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.45, 0.92));
        this.composer.addPass(new OutputPass());
      }
      this.composer.setPixelRatio(pr);
      this.composer.setSize(this.width, this.height);
    } else this.disposeComposer();
  }

  /** Lowers the internal resolution if the device can't keep up. */
  adapt(dt: number) {
    this.frameAvg = this.frameAvg * 0.95 + dt * 0.05;
    this.slow = this.frameAvg > 1 / 38 ? this.slow + dt : 0;
    if (this.slow > 3 && this.scale > 0.6) {
      this.scale *= 0.82;
      this.slow = 0;
      this.frameAvg = 1 / 60;
      this.resize();
    }
  }

  private drawViews(target: THREE.WebGLRenderTarget | null) {
    const r = this.renderer;
    const scene = this.scene!;
    const W = target ? target.width : this.width;
    const H = target ? target.height : this.height;
    const setViewport = (x: number, y: number, w: number, h: number, scissor: boolean) => {
      if (target) {
        target.viewport.set(x, y, w, h);
        target.scissor.set(x, y, w, h);
        target.scissorTest = scissor;
        r.setRenderTarget(target);
      } else {
        r.setRenderTarget(null);
        r.setViewport(x, y, w, h);
        r.setScissor(x, y, w, h);
        r.setScissorTest(scissor);
      }
    };
    r.autoClear = false;
    setViewport(0, 0, W, H, false);
    r.clear();
    for (const v of this.views) {
      const x = Math.round(v.rect.x * W);
      const w = Math.round(v.rect.w * W);
      const h = Math.round(v.rect.h * H);
      const y = Math.round((1 - v.rect.y - v.rect.h) * H);
      setViewport(x, y, w, h, true);
      const aspect = w / Math.max(1, h);
      if (Math.abs(v.camera.aspect - aspect) > 1e-3) {
        v.camera.aspect = aspect;
        v.camera.updateProjectionMatrix();
      }
      r.render(scene, v.camera);
      if (v.vmScene && v.vmCamera) {
        r.clearDepth();
        v.vmCamera.aspect = aspect;
        v.vmCamera.updateProjectionMatrix();
        r.render(v.vmScene, v.vmCamera);
      }
    }
    setViewport(0, 0, W, H, false);
    r.autoClear = true;
  }

  render(scene: THREE.Scene, views: ViewDesc[]) {
    this.scene = scene;
    this.views = views;
    if (this.composer) this.composer.render();
    else this.drawViews(null);
  }

  dispose() {
    this.disposeComposer();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
