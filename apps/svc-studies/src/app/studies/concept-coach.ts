import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { AiToolDescription, ServiceDb } from '@life-island/be-common';
import {
  AiAssistant,
  describeAiSteps,
  type AiAssistantStep,
} from '@life-island/be-nest';
import {
  conceptDraftOutputSchema,
  STUDY_CONCEPT_MAP_TOOL,
  type ConceptDraftOutput,
} from '@life-island/contracts';
import { CONFIG, SERVICE_DB, type StudiesConfig } from '../config.js';
import {
  CONCEPT_MAP_INSTRUCTIONS,
  cleanDraft,
  draftInput,
  type MapEntry,
} from './concept-map.js';

const DRAFT_STEP: AiAssistantStep = {
  stepId: 'draft',
  label: 'Draft the concepts',
  system: CONCEPT_MAP_INSTRUCTIONS,
  userTemplate:
    '<step>\n{path, stage, step, what it covers and what you can do after it}\n</step>\n\n<notes>\n{your notes on the step, if any}\n</notes>\n\n<map>\n{the concepts already on the map, by the step they came from}\n</map>',
  outputFormat: 'conceptDraftOutput',
  effort: 'low',
  maxTokens: 2000,
};

/** The concept map draft (studies.concept-map): a completed step's concepts and links. */
@Injectable()
export class ConceptCoach implements OnApplicationBootstrap {
  private readonly assistant: AiAssistant;

  constructor(
    @Inject(CONFIG) config: StudiesConfig,
    @Inject(SERVICE_DB) svc: ServiceDb,
  ) {
    this.assistant = new AiAssistant({
      toolId: STUDY_CONCEPT_MAP_TOOL,
      service: 'svc-studies',
      apiKey: config.anthropicApiKey,
      defaultModel: config.coachModel,
      svc,
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.assistant.describe([DRAFT_STEP]);
  }

  usesAi(): Promise<boolean> {
    return this.assistant.active();
  }

  /** Drafts a step's concepts; a 503 that says what to do when it is off. */
  async draft(
    material: string,
    notes: string | null,
    existing: readonly MapEntry[],
  ): Promise<
    Pick<ConceptDraftOutput, 'concepts' | 'links'> & { model: string }
  > {
    if (!(await this.assistant.active()))
      throw new ServiceUnavailableException(
        this.assistant.configured
          ? 'The concept map draft is turned off in Settings → AI tools. Turn it on there, or add the concepts yourself.'
          : 'The concept map draft uses the Claude API: set ANTHROPIC_API_KEY in .env and restart svc-studies, or add the concepts yourself.',
      );
    const { output, model } = await this.assistant.ask({
      step: DRAFT_STEP,
      user: draftInput(material, notes, existing),
      output: conceptDraftOutputSchema,
    });
    return {
      ...cleanDraft(
        output,
        existing.map((e) => e.name),
      ),
      model,
    };
  }
}

/** How the draft calls the model, as Settings' info button shows it. */
export function describeConceptTool(
  config: Pick<StudiesConfig, 'coachModel'>,
  active: boolean,
): AiToolDescription {
  return describeAiSteps(STUDY_CONCEPT_MAP_TOOL, active, config.coachModel, [
    DRAFT_STEP,
  ]);
}
