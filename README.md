# Resume Tracker – Hybrid Smart Matching ATS

Free ATS matching with **weighted scoring** and **fuzzy string matching** (no AI, no recurring cost). Built with Node.js, Express, and MongoDB.

## Features

- **Weighted scoring**: Core Skills 40%, Secondary Skills 20%, Experience 20%, Projects 10%, Education 10%
- **Fuzzy matching**: `string-similarity` for skills, education, and projects (no simple `includes()`)
- **Rule-based extraction**: Parse `rawText` to extract skills, experience years, education, projects, role keywords
- **Precompute**: Optional background match computation when resumes or jobs are saved (`PRECOMPUTE_MATCHES_ON_SAVE=1`)

## Setup

```bash
npm install
cp .env.example .env
# Edit .env: set MONGODB_URI (default: mongodb://localhost:27017/resume-tracker)
npm start
```

Open **http://localhost:3000** in a browser for the web UI.

## UI

The app serves a single-page UI at the root:

- **Resumes** – List resumes; add new (paste raw text and/or structured skills/education/experience); run **Extract** to parse `rawText` into skills, experience, education, projects.
- **Jobs** – List and create jobs with title, core/secondary skills, min experience, education, role keywords.
- **Matches** – Pick a job (and optionally one resume), click **Compute match** to score and store results; **Load** top candidates for a job or best jobs for a resume, with score breakdown (core, secondary, experience, projects, education).

## API

| Method | Path | Description |
|--------|------|-------------|
| POST | /resumes | Create resume (body: `userId`, `candidateId`, `rawText`, `extracted`) |
| GET | /resumes/:id | Get resume |
| PUT | /resumes/:id | Update resume; triggers precompute if enabled |
| POST | /resumes/:id/extract | Run rule-based extractor on `rawText`, update `extracted` |
| POST | /jobs | Create job (body: `title`, `requirements`, `weights`, `status`) |
| GET | /jobs | List jobs (query: `?status=open`) |
| GET | /jobs/:id | Get job |
| PUT | /jobs/:id | Update job; triggers precompute if enabled |
| POST | /matches/compute | Body: `{ jobId, resumeId }` or `{ jobId, resumeIds[] }` – compute and store scores |
| GET | /matches/job/:jobId | Top candidates for job (sorted by score) |
| GET | /matches/resume/:resumeId | Best matching jobs for resume |

## Environment

- `PORT` – Server port (default 3000)
- `MONGODB_URI` – MongoDB connection string
- `PRECOMPUTE_MATCHES_ON_SAVE=1` – Enable background match computation on resume/job create or update
- `SIMILARITY_THRESHOLD` – Fuzzy match threshold 0–1 (default 0.55). Lower = more lenient; higher = stricter.

Match run is limited to 100 resumes per request (configurable via `MAX_MATCH_RESUMES` in `src/config/weights.js`).

## Matching formula

Scores are 0–100. Each factor is 0–1; then:

`score = w_core×S_core + w_sec×S_secondary + w_exp×S_experience + w_proj×S_projects + w_edu×S_education`

Similarity threshold for fuzzy match is set by `SIMILARITY_THRESHOLD` (default 0.55).
