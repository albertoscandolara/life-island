import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  CertificationRequest,
  ConceptDraftDto,
  ConceptMapDto,
  ConceptMergeRequest,
  ConceptUpdateRequest,
  CheckpointProofRequest,
  FocusPresetDto,
  FocusPresetRequest,
  OutlineDecisionRequest,
  ScoutResourceRequest,
  StepResourceRemoveRequest,
  CourseRequest,
  PathBuilderRequest,
  PathCreateRequest,
  PathOutlineRequest,
  PathProgressRequest,
  RecallAnswerRequest,
  StepProgressRequest,
  StudiesOverviewDto,
  StudyPlanDto,
  StudyBlocksRequest,
  StudyPlanRequest,
  StudySessionRequest,
  TeachBackDto,
  TeachBackRequest,
  TrainingPlatformRequest,
} from '@life-island/contracts';
import type { Observable } from 'rxjs';

export const STUDIES_API = '/api/studies';

/** Client for svc-studies, the only service this module talks to (through the gateway). */
@Injectable({ providedIn: 'root' })
export class StudiesApi {
  private readonly http = inject(HttpClient);

  overview(): Observable<StudiesOverviewDto> {
    return this.http.get<StudiesOverviewDto>(`${STUDIES_API}/overview`);
  }

  addPlatform(request: TrainingPlatformRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/platforms`, request);
  }

  updatePlatform(
    id: string,
    request: TrainingPlatformRequest,
  ): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/platforms/${id}`, request);
  }

  platformOpened(id: string): Observable<void> {
    return this.http.post<void>(`${STUDIES_API}/platforms/${id}/opened`, {});
  }

  removePlatform(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/platforms/${id}`);
  }

  addCourse(request: CourseRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/courses`, request);
  }

  updateCourse(id: string, request: CourseRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/courses/${id}`, request);
  }

  removeCourse(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/courses/${id}`);
  }

  addCertification(request: CertificationRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(
      `${STUDIES_API}/certifications`,
      request,
    );
  }

  updateCertification(
    id: string,
    request: CertificationRequest,
  ): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/certifications/${id}`, request);
  }

  removeCertification(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/certifications/${id}`);
  }

  addSession(request: StudySessionRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/sessions`, request);
  }

  removeSession(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/sessions/${id}`);
  }

  addPath(request: PathCreateRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/paths`, request);
  }

  /** The path builder (AI tool): a draft for the editor, not saved. */
  draftPath(
    request: PathBuilderRequest,
  ): Observable<{ outline: PathOutlineRequest; model: string }> {
    return this.http.post<{ outline: PathOutlineRequest; model: string }>(
      `${STUDIES_API}/paths/draft`,
      request,
    );
  }

  editPath(pathId: string, outline: PathOutlineRequest): Observable<void> {
    return this.http.put<void>(
      `${STUDIES_API}/paths/${pathId}/outline`,
      outline,
    );
  }

  removePath(pathId: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/paths/${pathId}`);
  }

  setPath(pathId: string, request: PathProgressRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/paths/${pathId}`, request);
  }

  setStep(stepId: string, request: StepProgressRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/steps/${stepId}`, request);
  }

  addBlocks(request: StudyBlocksRequest): Observable<{ ids: string[] }> {
    return this.http.post<{ ids: string[] }>(`${STUDIES_API}/blocks`, request);
  }

  removeBlock(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/blocks/${id}`);
  }

  writeBrief(): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/briefs`, {});
  }

  addProof(request: CheckpointProofRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/proofs`, request);
  }

  updateProof(id: string, request: CheckpointProofRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/proofs/${id}`, request);
  }

  removeProof(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/proofs/${id}`);
  }

  answerRecall(id: string, request: RecallAnswerRequest): Observable<void> {
    return this.http.post<void>(`${STUDIES_API}/recall/${id}`, request);
  }

  teachBack(
    stepId: string,
    request: TeachBackRequest,
  ): Observable<TeachBackDto> {
    return this.http.post<TeachBackDto>(
      `${STUDIES_API}/steps/${stepId}/teach-back`,
      request,
    );
  }

  writePlan(request: StudyPlanRequest): Observable<StudyPlanDto> {
    return this.http.post<StudyPlanDto>(`${STUDIES_API}/plans`, request);
  }

  removePlan(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/plans/${id}`);
  }

  /** Refresh now: the resource scout scans the path under watch. */
  /** Refresh now, for one path you follow. */
  scoutScan(pathId: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${STUDIES_API}/scout/scans`, {
      pathId,
    });
  }

  removeStepResource(stepId: string, label: string): Observable<void> {
    const request: StepResourceRemoveRequest = { label };
    return this.http.post<void>(
      `${STUDIES_API}/steps/${encodeURIComponent(stepId)}/resources/remove`,
      request,
    );
  }

  rebuildMap(pathId: string): Observable<ConceptMapDto> {
    return this.http.post<ConceptMapDto>(
      `${STUDIES_API}/paths/${encodeURIComponent(pathId)}/map/rebuild`,
      {},
    );
  }

  decideResource(id: string, request: ScoutResourceRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/scout/resources/${id}`, request);
  }

  decideChange(id: string, request: OutlineDecisionRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/scout/changes/${id}`, request);
  }

  // ---- focus sessions
  /** One of your focus session types, within the Pomodoro rules. */
  addFocusPreset(request: FocusPresetRequest): Observable<FocusPresetDto> {
    return this.http.post<FocusPresetDto>(
      `${STUDIES_API}/focus-presets`,
      request,
    );
  }

  updateFocusPreset(id: string, request: FocusPresetRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/focus-presets/${id}`, request);
  }

  removeFocusPreset(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/focus-presets/${id}`);
  }

  // ---- concept map
  conceptMap(pathId: string): Observable<ConceptMapDto> {
    return this.http.get<ConceptMapDto>(
      `${STUDIES_API}/paths/${encodeURIComponent(pathId)}/map`,
    );
  }

  /** Adds concepts and links by name; the map comes back as it is now. */
  mergeConcepts(
    pathId: string,
    request: ConceptMergeRequest,
  ): Observable<ConceptMapDto> {
    return this.http.post<ConceptMapDto>(
      `${STUDIES_API}/paths/${encodeURIComponent(pathId)}/map`,
      request,
    );
  }

  updateConcept(id: string, request: ConceptUpdateRequest): Observable<void> {
    return this.http.put<void>(`${STUDIES_API}/concepts/${id}`, request);
  }

  removeConcept(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/concepts/${id}`);
  }

  removeConceptLink(id: string): Observable<void> {
    return this.http.delete<void>(`${STUDIES_API}/concept-links/${id}`);
  }

  /** The concept map draft (AI tool) for one step: nothing is saved. */
  draftConcepts(stepId: string): Observable<ConceptDraftDto> {
    return this.http.post<ConceptDraftDto>(
      `${STUDIES_API}/steps/${encodeURIComponent(stepId)}/map-draft`,
      {},
    );
  }
}
