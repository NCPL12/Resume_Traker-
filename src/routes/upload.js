const express = require('express');
const multer = require('multer');
const path = require('path');
const Resume = require('../models/Resume');
const Job = require('../models/Job');
const { extractTextFromFile } = require('../services/fileParser');
const { extractFromRawText, extractName, extractEmail, extractMobile } = require('../services/extractor');
const { parseJDToRequirements } = require('../services/jdParser');
const { runPrecomputeForResume, runPrecomputeForJob } = require('../services/precompute');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = (path.extname(file.originalname) || '').toLowerCase();
    if (['.pdf', '.txt'].includes(ext)) return cb(null, true);
    cb(new Error('Only PDF and TXT files are allowed'));
  },
});

const router = express.Router();

router.post('/resumes', upload.array('resumes', 50), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) return res.status(400).json({ error: 'No files uploaded' });

    const results = [];
    for (const file of files) {
      try {
        const text = await extractTextFromFile(file.buffer, file.originalname);
        const candidateId = path.basename(file.originalname, path.extname(file.originalname));
        const extracted = extractFromRawText(text);
        const name = extractName(text);
        const email = extractEmail(text);
        const mobile = extractMobile(text);
        const ext = (path.extname(file.originalname) || '').toLowerCase();
        const mimeType = ext === '.pdf' ? 'application/pdf' : 'text/plain';
        const doc = await Resume.create({
          candidateId: candidateId || undefined,
          name: name || undefined,
          email: email || undefined,
          mobile: mobile || undefined,
          rawText: text,
          extracted,
          fileBuffer: file.buffer,
          fileName: file.originalname,
          mimeType,
        });
        runPrecomputeForResume(doc._id);
        results.push({ id: doc._id, name: file.originalname, candidateId: doc.candidateId });
      } catch (err) {
        results.push({ name: file.originalname, error: err.message });
      }
    }
    res.status(201).json({ uploaded: results.filter((r) => r.id).length, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/jd', upload.single('jd'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const text = await extractTextFromFile(req.file.buffer, req.file.originalname);
    const title = path.basename(req.file.originalname, path.extname(req.file.originalname)).replace(/[-_]/g, ' ') || 'Imported JD';
    const requirements = parseJDToRequirements(text);
    const job = await Job.create({
      title,
      rawDescription: text,
      requirements,
      status: 'open',
    });
    runPrecomputeForJob(job._id);
    res.status(201).json({
      id: job._id,
      title: job.title,
      extracted: {
        coreSkills: requirements.coreSkills?.length || 0,
        secondarySkills: requirements.secondarySkills?.length || 0,
        minExperienceYears: requirements.minExperienceYears,
        education: requirements.education?.length || 0,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
