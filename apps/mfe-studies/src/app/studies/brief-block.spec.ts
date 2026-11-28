import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  LEARNING_PATHS,
  weekOf,
  type StudiesOverviewDto,
  type StudyBriefStatusDto,
} from '@life-island/contracts';
import { STUDIES_API } from '../api/studies-api';
import { BriefBlock } from './brief-block';
import { today } from './labels';

function render(brief: StudyBriefStatusDto) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(BriefBlock);
  fixture.componentRef.setInput('data', {
    brief,
    catalogue: [...LEARNING_PATHS],
    paths: [{ pathId: 'ai-coding', status: 'following' }],
  } as unknown as StudiesOverviewDto);
  fixture.detectChanges();
  return {
    fixture,
    element: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

describe('BriefBlock', () => {
  it('shows each item with one thing to try and the step it fits', () => {
    const { fixture, element } = render({
      ai: true,
      running: false,
      latest: {
        id: 'b',
        weekOf: weekOf(today()),
        createdAt: '2026-11-23T08:00:00Z',
        model: 'm',
        items: [
          {
            kind: 'release',
            pathId: 'ai-coding',
            title: 'Background agents',
            whatChanged: 'Agents can now run in the background.',
            why: 'You run agents every day.',
            url: 'https://example.com/a',
            action: 'Hand one ticket to a background agent.',
            stepId: 'ai-coding.daily.workflows',
          },
        ],
      },
    });
    expect(element.textContent).toContain('Background agents');
    expect(element.textContent).toContain(
      'Hand one ticket to a background agent.',
    );
    expect(element.textContent).toContain(
      'Open “Agentic workflows: plan, parallel and headless”',
    );
    expect(element.textContent).not.toContain('Write this week’s brief');
    let opened = '';
    fixture.componentInstance.openPath.subscribe((id) => (opened = id));
    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Open “'))!
      .click();
    expect(opened).toBe('ai-coding');
  });

  it('offers to write this week’s brief when there is none', () => {
    const { element, http } = render({
      ai: true,
      running: false,
      latest: null,
    });
    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Write this week’s brief'))!
      .click();
    http
      .expectOne(`${STUDIES_API}/briefs`)
      .flush({ id: 'x' }, { status: 202, statusText: 'Accepted' });
  });
});
