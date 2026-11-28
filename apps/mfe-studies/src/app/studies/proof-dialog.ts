import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  PROOF_KIND_LABELS,
  PROOF_KINDS,
  type CheckpointProofDto,
  type LearningPath,
  type ProofKind,
} from '@life-island/contracts';
import { UiButton, UiDialog, UiIcon } from '@life-island/design-system';
import type { Observable } from 'rxjs';
import { StudiesApi } from '../api/studies-api';
import { errorText, textOrNull, today } from './labels';

export interface ProofTarget {
  path: LearningPath;
  stageId: string;
  /** The proof to change; none adds one. */
  proof?: CheckpointProofDto;
}

interface ProofDraft {
  kind: ProofKind;
  title: string;
  url: string;
  note: string;
  doneOn: string;
}

/**
 * Proof of skill: what you show for a stage's checkpoint (a project, a pull
 * request, a talk, a write-up, something done at work), with its link.
 */
@Component({
  selector: 'studies-proof-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiDialog, UiIcon],
  templateUrl: './proof-dialog.html',
})
export class ProofDialog {
  private readonly api = inject(StudiesApi);

  readonly open = model(false);
  readonly target = input<ProofTarget | null>(null);
  readonly saved = output<void>();

  protected readonly kinds = PROOF_KINDS;
  protected readonly kindLabels = PROOF_KIND_LABELS;
  protected readonly draft = signal<ProofDraft>(this.blank());
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly stage = computed(() => {
    const t = this.target();
    return t?.path.stages.find((s) => s.id === t.stageId) ?? null;
  });

  constructor() {
    effect(() => {
      const t = this.target();
      if (!this.open()) return;
      untracked(() => {
        const p = t?.proof;
        this.draft.set(
          p
            ? {
                kind: p.kind,
                title: p.title,
                url: p.url ?? '',
                note: p.note ?? '',
                doneOn: p.doneOn,
              }
            : this.blank(),
        );
        this.error.set(null);
      });
    });
  }

  private blank(): ProofDraft {
    return { kind: 'project', title: '', url: '', note: '', doneOn: today() };
  }

  protected set(patch: Partial<ProofDraft>): void {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  protected save(): void {
    const t = this.target();
    const d = this.draft();
    if (!t || this.busy()) return;
    const request = {
      pathId: t.path.id,
      stageId: t.stageId,
      kind: d.kind,
      title: d.title,
      url: textOrNull(d.url),
      note: textOrNull(d.note),
      doneOn: d.doneOn,
    };
    this.busy.set(true);
    this.error.set(null);
    const call: Observable<unknown> = t.proof
      ? this.api.updateProof(t.proof.id, request)
      : this.api.addProof(request);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.open.set(false);
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(error, 'Could not save the proof.'));
      },
    });
  }

  protected remove(): void {
    const proof = this.target()?.proof;
    if (!proof || this.busy()) return;
    this.busy.set(true);
    this.api.removeProof(proof.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.open.set(false);
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(error, 'Could not remove the proof.'));
      },
    });
  }
}
