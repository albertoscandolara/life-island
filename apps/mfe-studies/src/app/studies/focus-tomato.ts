import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { FocusPhaseKind } from '@life-island/contracts';
import {
  loadSceneKit,
  placeKitModel,
  toHex,
  type SceneKit,
} from '@life-island/scene-kit';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Object3D,
} from 'three';

/** The Blender tomato timer (tools/scene-models `focus()`), next to this code. */
export const FOCUS_KIT_URL = new URL('focus/focus-kit.glb', import.meta.url)
  .href;

/** The dial of a kitchen timer goes round once in an hour. */
const DIAL_MINUTES = 60;
const BOUNCE_MS = 700;

/** How ripe the tomato is: green at the start of a focus, red at its end. */
export function ripeness(kind: FocusPhaseKind | null, share: number): number {
  if (kind !== 'focus') return 1;
  return Math.min(1, Math.max(0, share));
}

/** The dial's turn (radians): the minutes left, as on a wind-up timer. */
export function dialTurn(leftMs: number): number {
  const minutes = Math.min(DIAL_MINUTES, Math.max(0, leftMs / 60_000));
  return (minutes / DIAL_MINUTES) * Math.PI * 2;
}

/**
 * The Focus tab's 3D element (3D rule: it adds meaning): a kitchen tomato
 * timer whose dial turns back as the time runs out. During a focus the
 * tomato ripens from green to red; in a break it takes the break's colour
 * and leans back. It bounces once when a round ends. It renders only when
 * the time changes, stays still with reduced motion, and is decoration: the
 * time and the phase are written next to it. Without WebGL or the model it
 * shows a drawn tomato.
 */
@Component({
  selector: 'studies-focus-tomato',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas aria-hidden="true"></canvas>
    @if (fallback()) {
      <span class="flat" aria-hidden="true">🍅</span>
    }
    <span #probe class="probe"></span>`,
  styles: `
    :host {
      position: relative;
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 1;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      opacity: 0;
      transition: opacity var(--duration-slow) var(--ease-out);
    }
    :host(.ready) canvas {
      opacity: 1;
    }
    .flat {
      position: absolute;
      font-size: calc(var(--text-3xl) * 3);
      line-height: 1;
    }
    .probe {
      position: absolute;
      width: 0;
      height: 0;
      overflow: hidden;
      color: var(--viz-focus);
      background-color: var(--viz-short-break);
      border-color: var(--viz-long-break);
      outline-color: var(--tone-success);
    }
  `,
  host: { '[class.ready]': 'ready()' },
})
export class FocusTomato {
  /** The phase shown, or null before you start. */
  readonly kind = input<FocusPhaseKind | null>(null);
  /** Share of the phase gone by, 0 to 1. */
  readonly share = input(0);
  readonly leftMs = input(0);
  /** Rounds done: when it grows, the tomato bounces. */
  readonly rounds = input(0);

  protected readonly ready = signal(false);
  protected readonly fallback = signal(false);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly probe = viewChild.required<ElementRef<HTMLElement>>('probe');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private renderer: WebGLRenderer | null = null;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 50);
  private readonly timer = new Group();
  private top: Object3D | null = null;
  private kit: SceneKit | null = null;
  private readonly skin = new MeshStandardMaterial({ roughness: 0.38 });
  private palette = {
    focus: new Color(0xeb6834),
    short: new Color(0x1baf7a),
    long: new Color(0x6250d6),
    green: new Color(0x4a9d4f),
  };
  private observer: ResizeObserver | null = null;
  private themeObserver: MutationObserver | null = null;
  private frame = 0;
  private bounceFrom = 0;
  private lastRounds = -1;
  private readonly motion =
    typeof matchMedia === 'function' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    afterNextRender(() => this.start());
    effect(() => {
      this.kind();
      this.share();
      this.leftMs();
      this.draw();
    });
    effect(() => {
      const rounds = this.rounds();
      if (this.lastRounds >= 0 && rounds > this.lastRounds) this.bounce();
      this.lastRounds = rounds;
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private start(): void {
    try {
      this.renderer = new WebGLRenderer({
        canvas: this.canvas().nativeElement,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      this.fallback.set(true);
      return;
    }
    this.renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    this.camera.position.set(0, 1.25, 3.3);
    this.camera.lookAt(0, 0.42, 0);
    this.scene.add(new HemisphereLight(0xffffff, 0x556070, 2));
    const sun = new DirectionalLight(0xffffff, 1.6);
    sun.position.set(-2, 3, 3);
    this.scene.add(sun, this.timer);
    this.readPalette();
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host.nativeElement);
    this.themeObserver = new MutationObserver(() => {
      this.readPalette();
      this.draw();
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    void loadSceneKit(FOCUS_KIT_URL).then((kit) => {
      const body = kit?.models.get('tomato-body');
      const top = kit?.models.get('tomato-top');
      if (!kit || !body || !top || !this.renderer) {
        kit?.dispose();
        if (this.renderer) this.fallback.set(true);
        return;
      }
      this.kit = kit;
      const paint = (name: string) => (name === 'skin' ? this.skin : null);
      this.top = placeKitModel(top, paint);
      this.timer.add(placeKitModel(body, paint), this.top);
      this.ready.set(true);
      this.draw();
    });
  }

  private readPalette(): void {
    const style = getComputedStyle(this.probe().nativeElement);
    this.palette = {
      focus: new Color(toHex(style.color)),
      short: new Color(toHex(style.backgroundColor)),
      long: new Color(toHex(style.borderTopColor)),
      green: new Color(toHex(style.outlineColor)),
    };
  }

  private resize(): void {
    if (!this.renderer) return;
    const { clientWidth: w, clientHeight: h } = this.host.nativeElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  private bounce(): void {
    if (!this.motion || !this.renderer) return;
    this.bounceFrom = performance.now();
    cancelAnimationFrame(this.frame);
    const step = () => {
      this.draw();
      if (performance.now() - this.bounceFrom < BOUNCE_MS && !document.hidden)
        this.frame = requestAnimationFrame(step);
      else this.bounceFrom = 0;
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Puts the timer where the session is and renders one frame. */
  private draw(): void {
    if (!this.renderer || document.hidden) return;
    const kind = this.kind();
    const p = this.palette;
    const colour =
      kind === 'short' ? p.short : kind === 'long' ? p.long : p.focus;
    this.skin.color
      .copy(p.green)
      .lerp(colour, kind ? ripeness(kind, this.share()) : 1);
    if (this.top) this.top.rotation.y = -dialTurn(this.leftMs());
    // A break leans back, as if resting.
    const lean = kind === 'short' || kind === 'long' ? 0.16 : 0;
    this.timer.rotation.set(-lean, -0.35, 0);
    // One squash and stretch when a round ends.
    let sx = 1;
    let sy = 1;
    if (this.bounceFrom) {
      const t = Math.min(1, (performance.now() - this.bounceFrom) / BOUNCE_MS);
      const wave = Math.sin(t * Math.PI * 2) * (1 - t);
      sy = 1 - wave * 0.18;
      sx = 1 + wave * 0.1;
    }
    this.timer.scale.set(sx, sy, sx);
    this.renderer.render(this.scene, this.camera);
  }

  private stop(): void {
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.themeObserver?.disconnect();
    this.kit?.dispose();
    this.kit = null;
    this.skin.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
