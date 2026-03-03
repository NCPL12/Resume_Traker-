/**
 * Default ATS matching weights (sum to 100%).
 * Per-job overrides stored in job.weights.
 * Increase coreSkills weight for more skill-heavy roles; increase experience for senior roles.
 */
const DEFAULT_WEIGHTS = {
  coreSkills: 0.4,
  secondarySkills: 0.2,
  experience: 0.2,
  projects: 0.1,
  education: 0.1,
};

/** Fuzzy match threshold 0–1. Lower (e.g. 0.5) = more lenient; higher (e.g. 0.7) = stricter. */
const SIMILARITY_THRESHOLD = 0.55;

module.exports = {
  DEFAULT_WEIGHTS,
  SIMILARITY_THRESHOLD,
};
