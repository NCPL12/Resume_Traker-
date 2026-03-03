const express = require('express');
const router = express.Router();
const Job = require('../models/Job');
const MatchResult = require('../models/MatchResult');
const { runPrecomputeForJob } = require('../services/precompute');

router.post('/', async (req, res) => {
  try {
    const { title, requirements, weights, status } = req.body;
    const doc = await Job.create({
      title,
      requirements: requirements || {},
      weights: weights || undefined,
      status: status || 'open',
    });
    runPrecomputeForJob(doc._id);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const docs = await Job.find(filter).sort({ createdAt: -1 }).lean();
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { title, requirements, weights, status } = req.body;
    const doc = await Job.findByIdAndUpdate(
      req.params.id,
      { title, requirements, weights, status },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: 'Job not found' });
    runPrecomputeForJob(doc._id);
    res.json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const doc = await Job.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Job not found' });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const doc = await Job.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Job not found' });
    await MatchResult.deleteMany({ jobId: doc._id });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/bulk-delete', async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Provide ids array' });
    const result = await Job.deleteMany({ _id: { $in: ids } });
    await MatchResult.deleteMany({ jobId: { $in: ids } });
    res.json({ deleted: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
