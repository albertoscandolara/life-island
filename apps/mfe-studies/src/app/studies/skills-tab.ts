import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  learningPath,
  PATH_LEVEL_HINTS,
  PATH_LEVEL_LABELS,
  PATH_LEVELS,
  pathLevels,
  PROOF_KIND_LABELS,
  type CheckpointProofDto,
  type LearningPath,
  type PathLevel,
  type PathStage,
  type StudiesOverviewDto,
} from '@life-island/contracts';
import {
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
} from '@life-island/design-system';
import { dateText, safeUrl } from './labels';
import { ProofDialog, type ProofTarget } from './proof-dialog';

export interface LevelRow {
  path: LearningPath;
  reached: PathLevel | null;
  /** The levels this path has, in order, with whether you reached each. */
  ladder: { level: PathLevel; reached: boolean; proven: number; of: number }[];
  next: PathStage | null;
  proofs: number;
}

/** Your level on each path you follow, from the proofs you added. */
export function levelRows(data: StudiesOverviewDto): LevelRow[] {
  const yours = new Set(
    data.paths
      .filter((p) => p.status === 'following' || p.status === 'paused')
      .map((p) => p.pathId),
  );
  for (const p of data.proofs) yours.add(p.pathId);
  return data.catalogue
    .filter((path) => yours.has(path.id))
    .map((path) => {
      const levels = pathLevels(path, data.proofs);
      const order = levels.reached ? PATH_LEVELS.indexOf(levels.reached) : -1;
      const ladder = PATH_LEVELS.flatMap((level, i) => {
        const at = levels.stages.filter((s) => s.level === level);
        return at.length
          ? [
              {
                level,
                reached: i <= order,
                proven: at.filter((s) => s.proven).length,
                of: at.length,
              },
            ]
          : [];
      });
      return {
        path,
        reached: levels.reached,
        ladder,
        next: path.stages.find((s) => s.id === levels.nextStageId) ?? null,
        proofs: data.proofs.filter((p) => p.pathId === path.id).length,
      };
    });
}

/**
 * Skills: where your proofs put you on each path (Foundations to Expert),
 * the next checkpoint to prove, and every proof you added, ready for a CV.
 */
@Component({
  selector: 'studies-skills',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProofDialog, UiButton, UiCard, UiEmptyState, UiIcon],
  templateUrl: './skills-tab.html',
  styleUrls: ['./blocks.css', './skills-tab.css'],
})
export class SkillsTab {
  readonly data = input.required<StudiesOverviewDto>();
  readonly changed = output<void>();
  readonly openPath = output<string>();

  protected readonly levelLabels = PATH_LEVEL_LABELS;
  protected readonly levelHints = PATH_LEVEL_HINTS;
  protected readonly kindLabels = PROOF_KIND_LABELS;
  protected readonly dateText = dateText;
  protected readonly safeUrl = safeUrl;
  protected readonly rows = computed(() => levelRows(this.data()));
  protected readonly target = signal<ProofTarget | null>(null);

  protected pathName(id: string): string {
    return learningPath(id, this.data().catalogue)?.name ?? id;
  }

  protected stageTitle(proof: CheckpointProofDto): string {
    return (
      learningPath(proof.pathId, this.data().catalogue)?.stages.find(
        (s) => s.id === proof.stageId,
      )?.title ?? proof.stageId
    );
  }

  protected prove(path: LearningPath, stage: PathStage): void {
    this.target.set({ path, stageId: stage.id });
  }

  protected edit(proof: CheckpointProofDto): void {
    const path = learningPath(proof.pathId, this.data().catalogue);
    if (path) this.target.set({ path, stageId: proof.stageId, proof });
  }
}
