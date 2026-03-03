const express = require('express');
const router = express.Router();
const Specification = require('../models/Specification');

/** Parse pasted text into keywords: split by newline, comma, semicolon; trim; filter empty/short. */
function textToKeywords(text) {
  if (!text || typeof text !== 'string') return [];
  const raw = text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const seen = new Set();
  const keywords = [];
  for (const k of raw) {
    const n = k.toLowerCase();
    if (n.length < 2) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    keywords.push(k.trim());
  }
  return keywords.slice(0, 100);
}

router.get('/', async (req, res) => {
  try {
    const list = await Specification.find().sort({ createdAt: -1 }).lean();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, keywords: rawKeywords, sourceText } = req.body;
    const keywords = Array.isArray(rawKeywords) && rawKeywords.length > 0
      ? rawKeywords.map((k) => String(k).trim()).filter(Boolean)
      : textToKeywords(sourceText || '');
    if (keywords.length === 0) {
      return res.status(400).json({ error: 'Provide keywords array or sourceText to extract keywords from.' });
    }
    const spec = await Specification.create({
      name: name ? String(name).trim() : `Spec ${Date.now()}`,
      keywords,
      sourceText: sourceText ? String(sourceText).trim().slice(0, 5000) : undefined,
    });
    res.status(201).json(spec);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const spec = await Specification.findByIdAndDelete(req.params.id);
    if (!spec) return res.status(404).json({ error: 'Specification not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
