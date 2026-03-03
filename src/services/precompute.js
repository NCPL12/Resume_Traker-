const Resume = require('../models/Resume');
const Job = require('../models/Job');
const MatchResult = require('../models/MatchResult');
const { computeMatch } = require('./matchingEngine');

/**
 * Precompute match scores for a resume against all open jobs. Upserts MatchResult docs.
 */
async function precomputeForResume(resumeId) {
  const resume = await Resume.findById(resumeId);
  if (!resume) return;
  const jobs = await Job.find({ status: 'open' }).lean();
  for (const job of jobs) {
    const { score, breakdown } = computeMatch(resume, job);
    await MatchResult.findOneAndUpdate(
      { jobId: job._id, resumeId },
      { score, breakdown, matchedAt: new Date() },
      { upsert: true }
    );
  }
}

/**
 * Precompute match scores for a job against all resumes. Upserts MatchResult docs.
 */
async function precomputeForJob(jobId) {
  const job = await Job.findById(jobId);
  if (!job) return;
  const resumes = await Resume.find({}).lean();
  const weights = job.weights ? {
    coreSkills: job.weights.coreSkills,
    secondarySkills: job.weights.secondarySkills,
    experience: job.weights.experience,
    projects: job.weights.projects,
    education: job.weights.education,
  } : undefined;
  for (const resume of resumes) {
    const { score, breakdown } = computeMatch(resume, job, weights);
    await MatchResult.findOneAndUpdate(
      { jobId, resumeId: resume._id },
      { score, breakdown, matchedAt: new Date() },
      { upsert: true }
    );
  }
}

function runPrecomputeForResume(resumeId) {
  if (process.env.PRECOMPUTE_MATCHES_ON_SAVE !== '1') return;
  setImmediate(() => {
    precomputeForResume(resumeId).catch((err) => console.error('Precompute for resume failed:', err));
  });
}

function runPrecomputeForJob(jobId) {
  if (process.env.PRECOMPUTE_MATCHES_ON_SAVE !== '1') return;
  setImmediate(() => {
    precomputeForJob(jobId).catch((err) => console.error('Precompute for job failed:', err));
  });
}

module.exports = {
  precomputeForResume,
  precomputeForJob,
  runPrecomputeForResume,
  runPrecomputeForJob,
};