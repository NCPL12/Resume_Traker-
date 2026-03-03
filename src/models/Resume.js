const mongoose = require('mongoose');

const skillSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, enum: ['core', 'secondary'], default: 'secondary' },
}, { _id: false });

const educationSchema = new mongoose.Schema({
  degree: { type: String, required: true },
  field: { type: String, required: true },
  institution: { type: String },
}, { _id: false });

const projectSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  technologies: [{ type: String }],
}, { _id: false });

const extractedSchema = new mongoose.Schema({
  skills: [skillSchema],
  experienceYears: { type: Number, default: 0 },
  education: [educationSchema],
  projects: [projectSchema],
  roleKeywords: [{ type: String }],
}, { _id: false });

const resumeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  candidateId: { type: String, index: true },
  /** Extracted from resume text at upload; used for export and display */
  name: { type: String },
  email: { type: String },
  mobile: { type: String },
  rawText: { type: String },
  extracted: { type: extractedSchema, default: () => ({}) },
  /** Stored file blob (PDF/TXT binary) */
  fileBuffer: { type: Buffer },
  fileName: { type: String },
  mimeType: { type: String },
}, { timestamps: true });

resumeSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Resume', resumeSchema);
