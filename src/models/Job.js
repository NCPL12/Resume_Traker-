const mongoose = require('mongoose');
const { DEFAULT_WEIGHTS } = require('../config/weights');

const requirementsSchema = new mongoose.Schema({
  coreSkills: [{ type: String }],
  secondarySkills: [{ type: String }],
  minExperienceYears: { type: Number, default: 0 },
  education: [{ type: String }],
  roleKeywords: [{ type: String }],
}, { _id: false });

const weightsSchema = new mongoose.Schema({
  coreSkills: { type: Number },
  secondarySkills: { type: Number },
  experience: { type: Number },
  projects: { type: Number },
  education: { type: Number },
}, { _id: false });

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true },
  rawDescription: { type: String },
  requirements: { type: requirementsSchema, default: () => ({}) },
  weights: { type: weightsSchema },
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
}, { timestamps: true });

jobSchema.index({ status: 1, createdAt: -1 });

jobSchema.methods.getWeights = function () {
  const w = this.weights || {};
  return {
    coreSkills: w.coreSkills ?? DEFAULT_WEIGHTS.coreSkills,
    secondarySkills: w.secondarySkills ?? DEFAULT_WEIGHTS.secondarySkills,
    experience: w.experience ?? DEFAULT_WEIGHTS.experience,
    projects: w.projects ?? DEFAULT_WEIGHTS.projects,
    education: w.education ?? DEFAULT_WEIGHTS.education,
  };
};

module.exports = mongoose.model('Job', jobSchema);
