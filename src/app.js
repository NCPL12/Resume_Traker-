const express = require('express');
const path = require('path');
const resumesRouter = require('./routes/resumes');
const jobsRouter = require('./routes/jobs');
const matchesRouter = require('./routes/matches');
const uploadRouter = require('./routes/upload');
const specificationsRouter = require('./routes/specifications');

const app = express();
app.use(express.json());

app.use('/resumes', resumesRouter);
app.use('/jobs', jobsRouter);
app.use('/matches', matchesRouter);
app.use('/upload', uploadRouter);
app.use('/specifications', specificationsRouter);

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.use(express.static(path.join(__dirname, '..', 'public')));

module.exports = app;
