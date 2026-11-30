import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { parseOrThrow } from '@life-island/be-nest';
import {
  conceptMergeRequestSchema,
  conceptUpdateRequestSchema,
  type ConceptDraftDto,
  type ConceptMapDto,
} from '@life-island/contracts';
import { ConceptMapService } from './concept-map.service.js';

/** The concept map of each path: what you learned and how it connects. */
@Controller()
export class ConceptMapController {
  constructor(
    @Inject(ConceptMapService) private readonly maps: ConceptMapService,
  ) {}

  @Get('paths/:pathId/map')
  map(@Param('pathId') pathId: string): Promise<ConceptMapDto> {
    return this.maps.map(pathId);
  }

  /** Adds concepts and links by name: a name already on the map is reused. */
  @Post('paths/:pathId/map')
  @HttpCode(200)
  merge(
    @Param('pathId') pathId: string,
    @Body() body: unknown,
  ): Promise<ConceptMapDto> {
    return this.maps.merge(
      pathId,
      parseOrThrow(conceptMergeRequestSchema, body),
    );
  }

  /** Drafts the map again from your completed steps, in the background. */
  @Post('paths/:pathId/map/rebuild')
  @HttpCode(202)
  rebuild(@Param('pathId') pathId: string): Promise<ConceptMapDto> {
    return this.maps.rebuild(pathId);
  }

  @Put('concepts/:id')
  @HttpCode(204)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.maps.update(id, parseOrThrow(conceptUpdateRequestSchema, body));
  }

  @Delete('concepts/:id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.maps.remove(id);
  }

  @Delete('concept-links/:id')
  @HttpCode(204)
  removeLink(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.maps.removeLink(id);
  }

  /** The concept map draft (AI tool) for one step: nothing is saved. */
  @Post('steps/:stepId/map-draft')
  @HttpCode(200)
  draft(@Param('stepId') stepId: string): Promise<ConceptDraftDto> {
    return this.maps.draft(stepId);
  }
}
