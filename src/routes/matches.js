const mongoose = require('mongoose');
const express = require('express');
const router = express.Router();
const Resume = require('../models/Resume');
const Job = require('../models/Job');
const MatchResult = require('../models/MatchResult');
const { computeMatch } = require('../services/matchingEngine');
const { extractName, extractEmail, extractMobile, extractEducation } = require('../services/extractor');
const { MAX_MATCH_RESUMES } = require('../config/weights');

function isValidObjectId(id) {
  return id && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
}

function buildResumeExtracted(ext, educationStrings) {
  return {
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
}

router.post('/compute', async (req, res) => {
  try {
    const { jobId, resumeId, resumeIds } = req.body;
    if (!isValidObjectId(jobId)) return res.status(400).json({ error: 'Invalid jobId' });
    const ids = resumeIds && resumeIds.length ? resumeIds : resumeId ? [resumeId] : [];
    if (ids.length === 0) return res.status(400).json({ error: 'Provide jobId and resumeIds[] or resumeId' });
    if (ids.length > MAX_MATCH_RESUMES) return res.status(400).json({ error: `Maximum ${MAX_MATCH_RESUMES} resumes per match. Please select fewer.` });
    const validIds = ids.filter((id) => isValidObjectId(id));
    if (validIds.length !== ids.length) return res.status(400).json({ error: 'One or more resumeIds are invalid' });

    const job = await Job.findById(jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const resumes = await Resume.find({ _id: { $in: validIds } }).lean();
    const resumeMap = new Map(resumes.map((r) => [String(r._id), r]));
    const weights = job.getWeights();
    const now = new Date();
    const toUpsert = [];
    const computed = [];

    for (const rid of validIds) {
      const resume = resumeMap.get(String(rid));
      if (!resume) {
        computed.push({ resumeId: rid, error: 'Resume not found' });
        continue;
      }
      const { score, breakdown } = computeMatch(resume, job, weights);
      toUpsert.push({
        updateOne: {
          filter: { jobId, resumeId: rid },
          update: { $set: { score, breakdown, matchedAt: now } },
          upsert: true,
        },
      });
      const ext = resume.extracted || {};
      let educationList = ext.education || [];
      if (educationList.length === 0 && resume.rawText) {
        educationList = extractEducation(resume.rawText);
      }
      const educationStrings = educationList.map((e) => {
        const parts = [e.degree, e.field].filter(Boolean);
        if (e.institution) parts.push(e.institution);
        return parts.join(', ').replace(/\s+/g, ' ').trim();
      }).filter(Boolean);
      const resumeExtracted = buildResumeExtracted(ext, educationStrings);
      const name = resume.name || extractName(resume.rawText);
      const email = resume.email != null && resume.email !== '' ? resume.email : extractEmail(resume.rawText);
      const mobile = resume.mobile != null && resume.mobile !== '' ? resume.mobile : extractMobile(resume.rawText);
      computed.push({
        resumeId: rid,
        candidateId: resume.candidateId || rid,
        name: name || resume.candidateId || rid,
        score,
        breakdown,
        resumeExtracted,
        email: email || '',
        mobile: mobile || '',
      });
    }

    if (toUpsert.length > 0) await MatchResult.bulkWrite(toUpsert);

    const matchDocs = await MatchResult.find({ jobId, resumeId: { $in: validIds } }).select('resumeId _id').lean();
    const matchIdByResume = new Map(matchDocs.map((m) => [String(m.resumeId), m._id]));
    const results = computed.map((r) => {
      if (r.error) return r;
      return { ...r, matchId: matchIdByResume.get(String(r.resumeId)) };
    });

    const jobRequirements = job.requirements || {};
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
      .populate('resumeId', 'extracted candidateId userId name email mobile')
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
