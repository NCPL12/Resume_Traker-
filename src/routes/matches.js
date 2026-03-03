const express = require('express');
const router = express.Router();
const Resume = require('../models/Resume');
const Job = require('../models/Job');
const MatchResult = require('../models/MatchResult');
const { computeMatch } = require('../services/matchingEngine');
const { extractName, extractEmail, extractMobile } = require('../services/extractor');

router.post('/compute', async (req, res) => {
  try {
    const { jobId, resumeId, resumeIds } = req.body;
    const job = await Job.findById(jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const ids = resumeIds && resumeIds.length ? resumeIds : resumeId ? [resumeId] : [];
    if (ids.length === 0) return res.status(400).json({ error: 'Provide jobId and resumeId or resumeIds[]' });

    const results = [];
    const weights = job.getWeights();

    for (const rid of ids) {
      const resume = await Resume.findById(rid);
      if (!resume) {
        results.push({ resumeId: rid, error: 'Resume not found' });
        continue;
      }
      const { score, breakdown } = computeMatch(resume, job, weights);
      const match = await MatchResult.findOneAndUpdate(
        { jobId, resumeId: rid },
        { score, breakdown, matchedAt: new Date() },
        { upsert: true, new: true }
      );
      const ext = resume.extracted || {};
      const educationStrings = (ext.education || []).map((e) => {
        const parts = [e.degree, e.field].filter(Boolean);
        if (e.institution) parts.push(e.institution);
        return parts.join(', ').replace(/\s+/g, ' ').trim();
      }).filter(Boolean);
      const resumeExtracted = {
        skills: (ext.skills || []).map((s) => (typeof s === 'string' ? s : s.name)),
        education: educationStrings,
        experienceYears: ext.experienceYears,
        projects: (ext.projects || []).map((p) => {
          const techList = p.technologies || [];
          const shortTitle = (p.title || '').slice(0, 55).trim();
          return {
            title: shortTitle,
            technologies: techList,
            display: techList.length > 0 ? `${shortTitle} — ${techList.join(', ')}` : shortTitle,
          };
        }),
      };
      const name = extractName(resume.rawText);
      const email = extractEmail(resume.rawText);
      const mobile = extractMobile(resume.rawText);
      results.push({
        resumeId: rid,
        candidateId: resume.candidateId || rid,
        name: name || resume.candidateId || rid,
        score,
        breakdown,
        matchId: match._id,
        resumeExtracted,
        email,
        mobile,
      });
    }

    const jobRequirements = (job.requirements || {});
    res.json({
      jobId,
      jobTitle: job.title,
      jobRequirements: {
        coreSkills: jobRequirements.coreSkills || [],
        secondarySkills: jobRequirements.secondarySkills || [],
        minExperienceYears: jobRequirements.minExperienceYears,
        education: jobRequirements.education || [],
        roleKeywords: jobRequirements.roleKeywords || [],
      },
      results,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/job/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const docs = await MatchResult.find({ jobId })
      .sort({ score: -1 })
      .limit(limit)
      .populate('resumeId', 'extracted candidateId userId')
      .populate('jobId', 'title')
      .lean();
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/resume/:resumeId', async (req, res) => {
  try {
    const { resumeId } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const docs = await MatchResult.find({ resumeId })
      .sort({ score: -1 })
      .limit(limit)
      .populate('jobId', 'title requirements status')
      .lean();
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
