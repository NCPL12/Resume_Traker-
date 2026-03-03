const mongoose = require('mongoose');

const breakdownSchema = new mongoose.Schema({
  core: { type: Number },
  secondary: { type: Number },
  experience: { type: Number },
  projects: { type: Number },
  education: { type: Number },
}, { _id: false });

const matchResultSchema = new mongoose.Schema({
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true, index: true },
  score: { type: Number, required: true },
  breakdown: { type: breakdownSchema, required: true },
  matchedAt: { type: Date, default: Date.now },
});

matchResultSchema.index({ jobId: 1, score: -1 });
matchResultSchema.index({ resumeId: 1, score: -1 });

module.exports = mongoose.model('MatchResult', matchResultSchema);
