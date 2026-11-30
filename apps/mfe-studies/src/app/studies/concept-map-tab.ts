import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  CONCEPT_LINK_LABEL_MAX,
  CONCEPT_LINK_SUGGESTIONS,
  CONCEPT_NAME_MAX,
  CONCEPT_NOTE_MAX,
  conceptKey,
  type ConceptDraftDto,
  type ConceptDto,
  type ConceptMapDto,
  type ConceptMergeRequest,
  type StudiesOverviewDto,
} from '@life-island/contracts';
import {
  UiAiPanel,
  UiAiStatus,
  UiButton,
  UiCard,
  UiConceptMap,
  UiConfirmDialog,
  UiEmptyState,
  UiIcon,
} from '@life-island/design-system';
import { AiTool } from '@life-island/settings-ui';
import type { Observable } from 'rxjs';
import { StudiesApi } from '../api/studies-api';
import {
  focusStep,
  mapPicture,
  mapSections,
  pathSteps,
  stepConcepts,
} from './concept-map-view';
import { errorText } from './labels';

interface LinkForm {
  from: string;
  label: string;
  to: string;
}

/**
 * Concept map: the ideas of one path and how they connect, grown step by
 * step. It organises what you studied: a step you mark done adds its core
 * concepts, linked to the steps before it (AI tool studies.concept-map), and
 * Rebuild drafts the map again from your completed steps. You add, link, edit
 * and remove concepts yourself too. The same map is listed as text.
 */
@Component({
  selector: 'studies-concept-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AiTool,
    UiAiPanel,
    UiAiStatus,
    UiButton,
    UiCard,
    UiConceptMap,
    UiConfirmDialog,
    UiEmptyState,
    UiIcon,
  ],
  templateUrl: './concept-map-tab.html',
  styleUrls: ['./blocks.css', './concept-map-tab.css'],
})
export class ConceptMapTab {
  private readonly api = inject(StudiesApi);

  readonly data = input.required<StudiesOverviewDto>();
  readonly pathId = input<string | null>(null);
  readonly selectPath = output<string>();
  readonly openPaths = output<string>();

  protected readonly nameMax = CONCEPT_NAME_MAX;
  protected readonly noteMax = CONCEPT_NOTE_MAX;
  protected readonly labelMax = CONCEPT_LINK_LABEL_MAX;
  protected readonly suggestions = CONCEPT_LINK_SUGGESTIONS;

  protected readonly map = signal<ConceptMapDto | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  /** The concept you picked on the map or in the list. */
  protected readonly selectedId = signal<string | null>(null);
  /** The step you add to and bring forward; null shows the whole path. */
  protected readonly stepId = signal<string | null>(null);
  protected readonly onlyStep = signal(false);
  protected readonly concept = signal({ name: '', note: '' });
  protected readonly link = signal<LinkForm>({ from: '', label: '', to: '' });
  protected readonly editing = signal<{ name: string; note: string } | null>(
    null,
  );
  protected readonly removeOpen = signal(false);
  /** The draft, and what of it you keep (by name, and by link index). */
  protected readonly draft = signal<ConceptDraftDto | null>(null);
  protected readonly keepConcepts = signal<ReadonlySet<string>>(new Set());
  protected readonly keepLinks = signal<ReadonlySet<number>>(new Set());
  protected readonly drafting = signal(false);
  protected readonly draftError = signal<string | null>(null);
  protected readonly rebuildOpen = signal(false);
  /** Checks again while Claude works on the map. */
  private poll: ReturnType<typeof setTimeout> | null = null;

  /** Your paths first (followed or paused), then the rest. */
  protected readonly paths = computed(() => {
    const yours = new Set(
      this.data()
        .paths.filter((p) => p.status === 'following' || p.status === 'paused')
        .map((p) => p.pathId),
    );
    return [...this.data().catalogue].sort(
      (a, b) => Number(yours.has(b.id)) - Number(yours.has(a.id)),
    );
  });

  protected readonly path = computed(() => {
    const id = this.pathId();
    return this.paths().find((p) => p.id === id) ?? this.paths()[0] ?? null;
  });

  /** Only a change of path reloads the map, not a reload of the overview. */
  private readonly currentId = computed(() => this.path()?.id ?? null);

  protected readonly steps = computed(() => {
    const path = this.path();
    return path ? pathSteps(path) : [];
  });

  protected readonly step = computed(
    () => this.steps().find((s) => s.step.id === this.stepId()) ?? null,
  );

  protected readonly picture = computed(() => {
    const map = this.map();
    const path = this.path();
    return map && path && map.pathId === path.id ? mapPicture(map, path) : null;
  });

  protected readonly sections = computed(() => {
    const map = this.map();
    const path = this.path();
    return map && path ? mapSections(map, path) : [];
  });

  protected readonly highlight = computed(() => {
    const map = this.map();
    const id = this.stepId();
    return map && id && this.onlyStep() ? stepConcepts(map, id) : null;
  });

  protected readonly selected = computed(
    () => this.map()?.concepts.find((c) => c.id === this.selectedId()) ?? null,
  );

  /** The selected concept's links, as sentences, both ways. */
  protected readonly selectedLinks = computed(() => {
    const map = this.map();
    const c = this.selected();
    if (!map || !c) return [];
    const name = new Map(map.concepts.map((x) => [x.id, x.name]));
    return map.links
      .filter((l) => l.fromId === c.id || l.toId === c.id)
      .map((l) => ({
        id: l.id,
        text: `${name.get(l.fromId)} ${l.label} ${name.get(l.toId)}`,
      }));
  });

  protected readonly names = computed(
    () => this.map()?.concepts.map((c) => c.name) ?? [],
  );

  /** Names in the draft that are already on your map. */
  private readonly known = computed(
    () => new Set(this.names().map((n) => conceptKey(n))),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopPolling());
    // A new path: its map, and the step you are on.
    effect(() => {
      if (!this.currentId()) return;
      untracked(() => {
        const path = this.path();
        if (!path) return;
        const progress =
          this.data().paths.find((p) => p.pathId === path.id)?.steps ?? [];
        this.stepId.set(focusStep(path, progress));
        this.selectedId.set(null);
        this.draft.set(null);
        this.load(path.id);
      });
    });
  }

  protected load(pathId: string): void {
    this.stopPolling();
    this.api.conceptMap(pathId).subscribe({
      next: (map) => {
        if (map.pathId !== this.currentId()) return;
        this.show(map);
        this.error.set(null);
      },
      error: (e: unknown) =>
        this.error.set(errorText(e, 'Could not load the concept map.')),
    });
  }

  /** Shows a map, and checks again in a few seconds while Claude builds it. */
  private show(map: ConceptMapDto): void {
    this.map.set(map);
    this.stopPolling();
    if (map.building) this.poll = setTimeout(() => this.load(map.pathId), 3000);
  }

  private stopPolling(): void {
    if (this.poll) clearTimeout(this.poll);
    this.poll = null;
  }

  /** Drafts the map again from your completed steps; your own concepts stay. */
  protected rebuild(): void {
    const path = this.path();
    if (!path) return;
    this.busy.set('rebuild');
    this.api.rebuildMap(path.id).subscribe({
      next: (map) => {
        this.busy.set(null);
        this.rebuildOpen.set(false);
        this.selectedId.set(null);
        this.show(map);
        this.error.set(null);
      },
      error: (e: unknown) => {
        this.busy.set(null);
        this.rebuildOpen.set(false);
        this.error.set(errorText(e, 'Could not rebuild the map.'));
      },
    });
  }

  protected pick(id: string): void {
    this.selectedId.set(this.selectedId() === id ? null : id);
    this.editing.set(null);
  }

  protected stepTitle(c: ConceptDto): string | null {
    return this.steps().find((s) => s.step.id === c.stepId)?.step.title ?? null;
  }

  protected setConcept(patch: Partial<{ name: string; note: string }>): void {
    this.concept.update((c) => ({ ...c, ...patch }));
  }

  protected setLink(patch: Partial<LinkForm>): void {
    this.link.update((l) => ({ ...l, ...patch }));
  }

  protected addConcept(): void {
    const { name, note } = this.concept();
    if (!name.trim()) return;
    this.save(
      'concept',
      { stepId: this.stepId(), concepts: [{ name, note }] },
      () => this.concept.set({ name: '', note: '' }),
    );
  }

  protected addLink(): void {
    const l = this.link();
    if (!l.from.trim() || !l.to.trim() || !l.label.trim()) return;
    this.save('link', { stepId: this.stepId(), links: [l] }, () =>
      this.link.set({ from: l.from, label: '', to: '' }),
    );
  }

  /** Links the selected concept from the form's first field. */
  protected linkFrom(c: ConceptDto): void {
    this.setLink({ from: c.name });
    document.getElementById('concept-link-label')?.focus();
  }

  protected draftStep(): void {
    const id = this.stepId();
    if (!id || this.drafting()) return;
    this.drafting.set(true);
    this.draftError.set(null);
    this.api.draftConcepts(id).subscribe({
      next: (draft) => {
        this.drafting.set(false);
        this.draft.set(draft);
        this.keepConcepts.set(new Set(draft.concepts.map((c) => c.name)));
        this.keepLinks.set(new Set(draft.links.map((_, i) => i)));
      },
      error: (e: unknown) => {
        this.drafting.set(false);
        this.draftError.set(errorText(e, 'Claude could not draft it.'));
      },
    });
  }

  protected isKnown(name: string): boolean {
    return this.known().has(conceptKey(name));
  }

  protected toggleConcept(name: string): void {
    this.keepConcepts.update((set) => toggle(set, name));
  }

  protected toggleLink(index: number): void {
    this.keepLinks.update((set) => toggle(set, index));
  }

  /** Keeps what you ticked; a link brings its ends along. */
  protected keepDraft(): void {
    const draft = this.draft();
    if (!draft) return;
    const concepts = draft.concepts.filter((c) =>
      this.keepConcepts().has(c.name),
    );
    const links = draft.links.filter((_, i) => this.keepLinks().has(i));
    if (!concepts.length && !links.length) return;
    this.save(
      'draft',
      { stepId: draft.stepId, concepts, links, ai: true },
      () => this.draft.set(null),
    );
  }

  protected startEdit(c: ConceptDto): void {
    this.editing.set({ name: c.name, note: c.note ?? '' });
  }

  protected setEdit(patch: Partial<{ name: string; note: string }>): void {
    this.editing.update((e) => (e ? { ...e, ...patch } : e));
  }

  protected saveEdit(c: ConceptDto): void {
    const e = this.editing();
    if (!e?.name.trim()) return;
    this.run(
      'edit',
      this.api.updateConcept(c.id, {
        name: e.name,
        note: e.note,
        stepId: c.stepId,
      }),
      () => this.editing.set(null),
    );
  }

  protected removeConcept(c: ConceptDto): void {
    this.run('remove', this.api.removeConcept(c.id), () => {
      this.removeOpen.set(false);
      this.selectedId.set(null);
    });
  }

  protected removeLink(id: string): void {
    this.run(id, this.api.removeConceptLink(id));
  }

  private save(
    key: string,
    request: ConceptMergeRequest,
    done: () => void,
  ): void {
    const path = this.path();
    if (!path) return;
    this.busy.set(key);
    this.api.mergeConcepts(path.id, request).subscribe({
      next: (map) => {
        this.busy.set(null);
        this.show(map);
        this.error.set(null);
        done();
      },
      error: (e: unknown) => {
        this.busy.set(null);
        this.error.set(errorText(e, 'Could not save it to the map.'));
      },
    });
  }

  private run(key: string, call: Observable<void>, done?: () => void): void {
    const path = this.path();
    if (!path) return;
    this.busy.set(key);
    call.subscribe({
      next: () => {
        this.busy.set(null);
        done?.();
        this.load(path.id);
      },
      error: (e: unknown) => {
        this.busy.set(null);
        this.error.set(errorText(e, 'Could not change the map.'));
      },
    });
  }
}

function toggle<T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
