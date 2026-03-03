const express = require('express');
const router = express.Router();
const Resume = require('../models/Resume');
const MatchResult = require('../models/MatchResult');
const { extractFromRawText, extractName, extractEmail, extractMobile } = require('../services/extractor');
const { runPrecomputeForResume } = require('../services/precompute');

router.post('/', async (req, res) => {
  try {
    const { userId, candidateId, rawText, extracted } = req.body;
    const doc = await Resume.create({
      userId,
      candidateId,
      rawText: rawText || undefined,
      extracted: extracted || {},
    });
    runPrecomputeForResume(doc._id);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

const RESUME_LIST_SELECT = '-fileBuffer';

router.get('/', async (req, res) => {
  try {
    const docs = await Resume.find({}).select(RESUME_LIST_SELECT).sort({ createdAt: -1 }).lean();
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Serve stored file blob for view/download (must be before /:id) */
router.get('/:id/file', async (req, res) => {
  try {
    const doc = await Resume.findById(req.params.id).select('fileBuffer fileName mimeType');
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    if (!doc.fileBuffer || doc.fileBuffer.length === 0) {
      return res.status(404).json({ error: 'No file stored for this resume' });
    }
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    const name = doc.fileName || `resume-${req.params.id}.pdf`;
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(name)}"`);
    res.setHeader('Content-Length', doc.fileBuffer.length);
    res.send(doc.fileBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const doc = await Resume.findById(req.params.id).select(RESUME_LIST_SELECT);
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const update = {};
    if (req.body.userId !== undefined) update.userId = req.body.userId;
    if (req.body.candidateId !== undefined) update.candidateId = req.body.candidateId;
    if (req.body.rawText !== undefined) update.rawText = req.body.rawText;
    if (req.body.extracted !== undefined) update.extracted = req.body.extracted;
    const doc = await Resume.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    runPrecomputeForResume(doc._id);
    res.json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/extract', async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);
    if (!resume) return res.status(404).json({ error: 'Resume not found' });
    if (!resume.rawText) return res.status(400).json({ error: 'No rawText to extract from' });
    const extracted = extractFromRawText(resume.rawText);
    resume.extracted = extracted;
    resume.name = extractName(resume.rawText) || resume.name;
    resume.email = extractEmail(resume.rawText) || resume.email;
    resume.mobile = extractMobile(resume.rawText) || resume.mobile;
    await resume.save();
    res.json(resume);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const doc = await Resume.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    await MatchResult.deleteMany({ resumeId: doc._id });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/bulk-delete', async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Provide ids array' });
    const result = await Resume.deleteMany({ _id: { $in: ids } });
    await MatchResult.deleteMany({ resumeId: { $in: ids } });
    res.json({ deleted: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
