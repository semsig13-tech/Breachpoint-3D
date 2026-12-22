/** Keyboard, mouse (pointer lock with fallback), touch and gamepad input. */

export interface TouchInput {
  moveX: number;
  moveY: number;
  lookDX: number;
  lookDY: number;
  fire: boolean;
  firePressed: boolean;
  altPressed: boolean;
  reloadPressed: boolean;
  crouch: boolean;
  jumpPressed: boolean;
  use: boolean;
  pickupPressed: boolean;
  cyclePressed: boolean;
  grenadePressed: boolean;
  scoreboard: boolean;
}

export interface PadInput {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  down: boolean[];
  pressed: boolean[];
}

const emptyTouch = (): TouchInput => ({
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, fire: false, firePressed: false, altPressed: false, reloadPressed: false,
  crouch: false, jumpPressed: false, use: false, pickupPressed: false, cyclePressed: false, grenadePressed: false, scoreboard: false,
});

const BLOCKED_KEYS = new Set([
  "Tab", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "NumpadEnter", "Quote", "Semicolon", "Slash",
]);

/** keys captured by the Keyboard Lock API in fullscreen, so Ctrl+W etc. reach the game */
const LOCK_KEYS = [
  ..."WASDQERFGBCVNHJKLIOPUMYT".split("").map((c) => `Key${c}`),
  "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Tab", "Space", "Enter", "Semicolon", "Slash",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight",
];

type KeyboardLock = { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void };

export class InputManager {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouse = { dx: 0, dy: 0, down: [false, false, false], pressed: [false, false, false], wheel: 0 };
  touch = emptyTouch();
  pads: PadInput[] = [];
  private padPrev = new Map<number, boolean[]>();
  /** true while the match is running and unpaused */
  active = false;
  locked = false;
  lockFailed = false;
  /** request fullscreen (and keyboard lock) together with the mouse */
  wantFullscreen = true;
  private lastTouch = 0;
  private edgeTurn = 0;
  private expectUnlock = false;
  private everLocked = false;
  private errorCount = 0;
  onEscape?: () => void;
  onLockLost?: () => void;
  onLockFailed?: () => void;

  constructor(private target: HTMLElement) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.releaseAll);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("touchstart", this.onTouchStart, { passive: true });
    window.addEventListener("wheel", this.onWheel, { passive: false });
    target.addEventListener("mousedown", this.onMouseDown);
    target.addEventListener("contextmenu", this.onContext);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("pointerlockerror", this.onLockError);
  }

  dispose() {
    this.exitLock();
    this.keyboard()?.unlock?.();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.releaseAll);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("touchstart", this.onTouchStart);
    window.removeEventListener("wheel", this.onWheel);
    this.target.removeEventListener("mousedown", this.onMouseDown);
    this.target.removeEventListener("contextmenu", this.onContext);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    document.removeEventListener("pointerlockerror", this.onLockError);
  }

  private keyboard(): KeyboardLock | undefined {
    return (navigator as unknown as { keyboard?: KeyboardLock }).keyboard;
  }

  private isTouchNow() {
    return Date.now() - this.lastTouch < 1500 || window.matchMedia("(pointer: coarse)").matches;
  }

  requestLock() {
    if (this.isTouchNow()) return;
    // without a user gesture the browser refuses anyway (e.g. a LAN match started by the host)
    const activation = (navigator as unknown as { userActivation?: { isActive: boolean } }).userActivation;
    if (activation && !activation.isActive) return;
    this.requestPointer();
    this.requestFullscreen();
  }

  private requestPointer() {
    if (this.lockFailed || document.pointerLockElement === this.target) return;
    try {
      const res = this.target.requestPointerLock() as unknown as Promise<void> | undefined;
      res?.catch?.((err: Error) => {
        // A quick re-lock after Esc is rejected by the browser; only give up when it is truly unsupported.
        if (!this.everLocked && err && (err.name === "NotSupportedError" || (err.name === "SecurityError" && /sandbox/i.test(err.message)))) this.fail();
      });
    } catch {
      this.fail();
    }
  }

  private requestFullscreen() {
    if (!this.wantFullscreen) return;
    const lockKeys = () => void this.keyboard()?.lock?.(LOCK_KEYS)?.catch(() => {});
    if (document.fullscreenElement) {
      lockKeys();
      return;
    }
    try {
      document.documentElement.requestFullscreen?.({ navigationUI: "hide" })?.then(lockKeys).catch(() => {});
    } catch {
      /* not allowed in this frame */
    }
  }

  exitLock() {
    if (document.pointerLockElement) {
      this.expectUnlock = true;
      document.exitPointerLock();
    }
  }

  private fail() {
    if (this.lockFailed) return;
    this.lockFailed = true;
    this.onLockFailed?.();
  }

  private onLockError = () => {
    // Errors after a successful lock are just the browser's short re-lock cooldown.
    if (this.everLocked) return;
    // Otherwise treat repeated errors (sandboxed iframes) as unsupported.
    this.errorCount++;
    if (this.errorCount >= 2 || window.self !== window.top) this.fail();
  };

  private onLockChange = () => {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.target;
    if (this.locked) this.everLocked = true;
    if (was && !this.locked) {
      this.releaseAll();
      if (!this.expectUnlock && this.active) this.onLockLost?.();
    }
    this.expectUnlock = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      if (!this.locked && !e.repeat) this.onEscape?.();
      return;
    }
    if (!this.active) return;
    // Ctrl is crouch: swallow Ctrl+S, Ctrl+D, Ctrl+F, Ctrl+R and friends
    if (e.ctrlKey || e.metaKey || BLOCKED_KEYS.has(e.code) || /^(Numpad|Key|Digit|Control)/.test(e.code)) e.preventDefault();
    if (!e.repeat) this.pressed.add(e.code);
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.active || Date.now() - this.lastTouch < 800) return;
    e.preventDefault();
    if (!this.locked && !this.lockFailed) {
      this.requestLock();
      return;
    }
    if (e.button < 3) {
      this.mouse.down[e.button] = true;
      this.mouse.pressed[e.button] = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button < 3) this.mouse.down[e.button] = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.active || Date.now() - this.lastTouch < 800) return;
    if (this.locked) {
      if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    } else if (this.lockFailed) {
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
      const f = e.clientX / window.innerWidth;
      this.edgeTurn = f < 0.04 ? -1 : f > 0.96 ? 1 : 0;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.active) return;
    // Ctrl + wheel would zoom the page while crouching
    e.preventDefault();
    this.mouse.wheel += Math.sign(e.deltaY);
  };

  private onContext = (e: Event) => e.preventDefault();

  private onTouchStart = () => {
    this.lastTouch = Date.now();
  };

  releaseAll = () => {
    this.keys.clear();
    this.pressed.clear();
    this.mouse.down = [false, false, false];
    this.mouse.pressed = [false, false, false];
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
    this.edgeTurn = 0;
    this.touch = emptyTouch();
  };

  poll() {
    if (this.lockFailed && this.active && this.edgeTurn) this.mouse.dx += this.edgeTurn * 9;
    this.pads = [];
    let raw: (Gamepad | null)[] = [];
    try {
      raw = navigator.getGamepads ? navigator.getGamepads() : [];
    } catch {
      /* gamepads blocked by the embedding page */
    }
    for (const gp of raw) {
      if (!gp || !gp.connected) continue;
      const down = gp.buttons.map((b) => b.pressed || b.value > 0.4);
      const prev = this.padPrev.get(gp.index) ?? [];
      const pressed = down.map((d, i) => d && !prev[i]);
      this.padPrev.set(gp.index, down);
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      this.pads.push({ lx: dz(gp.axes[0] ?? 0), ly: dz(gp.axes[1] ?? 0), rx: dz(gp.axes[2] ?? 0), ry: dz(gp.axes[3] ?? 0), down, pressed });
    }
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
    this.mouse.pressed = [false, false, false];
    const t = this.touch;
    t.lookDX = t.lookDY = 0;
    t.firePressed = t.altPressed = t.reloadPressed = t.jumpPressed = t.cyclePressed = t.grenadePressed = t.pickupPressed = false;
  }
}
