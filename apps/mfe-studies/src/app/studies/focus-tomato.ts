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
  type SceneKit,
} from '@life-island/scene-kit';
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  PCFSoftShadowMap,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** The Blender tomato timer (tools/scene-models `focus()`), next to this code. */
export const FOCUS_KIT_URL = new URL('focus/focus-kit.glb', import.meta.url)
  .href;

/** The dial of a kitchen timer goes round once in an hour. */
const DIAL_MINUTES = 60;
const BOUNCE_MS = 700;

/**
 * The dial's turn (radians): the minutes left, as on a wind-up timer. The
 * model prints minute m at -m/60 of a turn, so this turn brings it under the
 * pointer.
 */
export function dialTurn(leftMs: number): number {
  const minutes = Math.min(DIAL_MINUTES, Math.max(0, leftMs / 60_000));
  return (minutes / DIAL_MINUTES) * Math.PI * 2;
}

/**
 * The Focus tab's 3D element (3D rule: it adds meaning): the kitchen tomato
 * timer the Pomodoro technique is named after, standing on the kitchen table
 * of the running card. Like the real one, its numbered dial turns back under
 * the pointer as the time runs out, so the pointer always reads the minutes
 * left. In a break it leans back; it bounces once when a round ends. It renders only when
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
    }`,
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
  `,
  host: { '[class.ready]': 'ready()' },
})
export class FocusTomato {
  /** The phase shown, or null before you start. */
  readonly kind = input<FocusPhaseKind | null>(null);
  readonly leftMs = input(0);
  /** Rounds done: when it grows, the tomato bounces. */
  readonly rounds = input(0);

  protected readonly ready = signal(false);
  protected readonly fallback = signal(false);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private renderer: WebGLRenderer | null = null;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 50);
  private readonly timer = new Group();
  private dial: Object3D | null = null;
  private kit: SceneKit | null = null;
  private environment: Texture | null = null;
  private readonly shadow = new ShadowMaterial({ opacity: 0.28 });
  private readonly ground = new PlaneGeometry(6, 6);
  private observer: ResizeObserver | null = null;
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
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    // A soft room to reflect, so the plastic shines like the real one.
    const pmrem = new PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.55;
    this.camera.position.set(0, 1.05, 3.05);
    this.camera.lookAt(0, 0.4, 0);
    this.scene.add(new HemisphereLight(0xfff4e8, 0x5a3a20, 0.9));
    // Light from the top-left, as everywhere in the design system.
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(-1.6, 3, 1.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 6;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -1.2;
    sun.shadow.camera.right = sun.shadow.camera.top = 1.2;
    // The table only shows the timer's shadow: the wood is the card's.
    const table = new Mesh(this.ground, this.shadow);
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    this.scene.add(sun, table, this.timer);
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host.nativeElement);
    void loadSceneKit(FOCUS_KIT_URL).then((kit) => {
      const top = kit?.models.get('tomato-top');
      const dial = kit?.models.get('tomato-dial');
      if (!kit || !top || !dial || !this.renderer) {
        kit?.dispose();
        if (this.renderer) this.fallback.set(true);
        return;
      }
      this.kit = kit;
      // The timer keeps its own colours: it looks the same in both themes.
      this.dial = placeKitModel(dial, () => null, true);
      this.timer.add(
        placeKitModel(top, () => null, true),
        this.dial,
      );
      this.ready.set(true);
      this.draw();
    });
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
    if (this.dial) this.dial.rotation.y = dialTurn(this.leftMs());
    // A break leans back, as if resting.
    const lean = kind === 'short' || kind === 'long' ? 0.16 : 0;
    this.timer.rotation.set(-lean, 0, 0);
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
    this.kit?.dispose();
    this.kit = null;
    this.shadow.dispose();
    this.ground.dispose();
    this.environment?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
