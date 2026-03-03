const mongoose = require('mongoose');

const specificationSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  keywords: [{ type: String }],
  sourceText: { type: String },
}, { timestamps: true });

specificationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Specification', specificationSchema);
