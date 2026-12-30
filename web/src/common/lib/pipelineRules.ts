import type { ApplicationStatus, JobPostingStatus } from '../api/types';

export const MAX_BATCH_SIZE = 5;
export const MAX_NOTE_LENGTH = 2000;
export const MAX_CV_UPLOAD_BYTES = 4 * 1024 * 1024;
export const ALLOWED_CV_EXTENSIONS = ['.pdf', '.docx', '.txt'] as const;

const APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  New: ['Shortlisted', 'Interview', 'Rejected'],
  Shortlisted: ['Interview', 'Hired', 'Rejected'],
  Interview: ['Shortlisted', 'Hired', 'Rejected'],
  Rejected: ['New', 'Shortlisted'],
  Hired: [],
};

const JOB_STATUS_TRANSITIONS: Record<JobPostingStatus, JobPostingStatus[]> = {
  Draft: ['Open', 'Closed'],
  Open: ['Closed'],
  Closed: ['Open'],
};

export function getAllowedNextApplicationStatuses(current: ApplicationStatus): ApplicationStatus[] {
  return APPLICATION_TRANSITIONS[current];
}

export function canTransitionApplicationStatus(
  current: ApplicationStatus,
  target: ApplicationStatus
): boolean {
  return APPLICATION_TRANSITIONS[current].includes(target);
}

export function getAllowedNextJobStatuses(current: JobPostingStatus): JobPostingStatus[] {
  return JOB_STATUS_TRANSITIONS[current];
}