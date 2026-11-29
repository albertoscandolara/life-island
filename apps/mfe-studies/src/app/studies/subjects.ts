import {
  learningPath,
  pathStep,
  STUDY_TOPIC_LABELS,
  type StudiesOverviewDto,
  type StudyTopic,
} from '@life-island/contracts';

/*
 * What a session can be about, as one value: `step:<id>`, `course:<id>` or
 * `topic:<topic>`. Logging by hand and the focus timer offer the same list.
 */

export interface SubjectOption {
  value: string;
  label: string;
}

export interface SessionSubjects {
  /** The open steps of each path you follow, a few per path. */
  steps: { label: string; items: SubjectOption[] }[];
  courses: SubjectOption[];
}

export function sessionSubjects(data: StudiesOverviewDto): SessionSubjects {
  const steps = data.paths
    .filter((p) => p.status === 'following')
    .map((p) => ({
      label: learningPath(p.pathId, data.catalogue)?.name ?? p.pathId,
      items: p.steps
        .filter((s) => s.status !== 'done')
        .slice(0, 6)
        .map((s) => ({
          value: `step:${s.stepId}`,
          label: pathStep(s.stepId, data.catalogue)?.title ?? s.stepId,
        })),
    }))
    .filter((g) => g.items.length);
  const courses = data.courses
    .filter((c) => c.status === 'in_progress' || c.status === 'planned')
    .map((c) => ({ value: `course:${c.id}`, label: c.title }));
  return { steps, courses };
}

export interface Subject {
  stepId: string | null;
  courseId: string | null;
  topic: StudyTopic | undefined;
  title: string;
}

/** The session's step, course or topic, and its name. */
export function subjectOf(value: string, data: StudiesOverviewDto): Subject {
  const [kind, id = ''] = value.split(/:(.*)/s) as [string, string?];
  if (kind === 'step')
    return {
      stepId: id,
      courseId: null,
      topic: undefined,
      title: pathStep(id, data.catalogue)?.title ?? 'A step',
    };
  if (kind === 'course')
    return {
      stepId: null,
      courseId: id,
      topic: undefined,
      title: data.courses.find((c) => c.id === id)?.title ?? 'A course',
    };
  if (kind === 'topic' && id in STUDY_TOPIC_LABELS)
    return {
      stepId: null,
      courseId: null,
      topic: id as StudyTopic,
      title: STUDY_TOPIC_LABELS[id as StudyTopic],
    };
  return {
    stepId: null,
    courseId: null,
    topic: undefined,
    title: 'Just studying',
  };
}
