/**
 * Rule-based extraction from resume rawText (no AI).
 * Skills: dictionary match + tokenization. Experience: regex. Education: regex. Projects: section parsing.
 * Name, email, mobile: regex and line patterns for accurate export.
 */
const { canonicalizeSkill } = require('./skillOntology');

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+91[\s.-]*)?(?:(?:\d{2,4}[\s.-]*)?\d{3}[\s.-]*\d{3}[\s.-]*\d{4}|\d{10})/g;
const NAME_LABEL_REGEX = /(?:^|\n)\s*(?:Name|Full\s*Name|Candidate\s*Name|Applicant)\s*[:\s\-]*\s*([^\n\r]+)/im;
const JOB_TITLE_KEYWORDS = /^(?:Software|Senior|Staff|Principal|Junior|Lead|Associate|Full\s*Stack|Front\s*End|Back\s*End|DevOps|Data)\s+.+(?:Engineer|Developer|Manager|Analyst|Architect|Designer|Consultant)$/i;

const SKILL_DICTIONARY = [
  'JavaScript', 'TypeScript', 'Node.js', 'React', 'Vue', 'Angular', 'Python', 'Java', 'C#', 'Go', 'Rust',
  'REST', 'REST APIs', 'API', 'GraphQL', 'SQL', 'MongoDB', 'PostgreSQL', 'Redis', 'AWS', 'Docker', 'Kubernetes',
  'Git', 'CI/CD', 'Agile', 'Scrum', 'Linux', 'HTML', 'CSS', 'Express', 'Fastify', 'Next.js', 'Redux',
  'Machine Learning', 'Data Science', 'TensorFlow', 'PyTorch', 'Testing', 'Jest', 'Mocha', 'TDD',
  'Azure', 'GCP', 'Google Cloud', 'Terraform', 'Kafka', 'Elasticsearch', 'Microservices', 'Nginx', 'Webpack',
  'Vite', 'Svelte', 'Tailwind', 'Bootstrap', 'RESTful', 'gRPC', 'WebSockets', 'OAuth', 'JWT',
  'Jenkins', 'GitHub Actions', 'CircleCI', 'Ansible', 'Prometheus', 'Grafana', 'ELK',
].map((s) => s.toLowerCase());

const DEGREE_PATTERNS = [
  /\b(?:B\.?S\.?|B\.?Sc\.?|Bachelor(?:\s+of\s+Science)?)\b/i,
  /\b(?:M\.?S\.?|M\.?Sc\.?|Master(?:\s+of\s+Science)?)\b/i,
  /\b(?:B\.?A\.?|Bachelor(?:\s+of\s+Arts)?)\b/i,
  /\b(?:M\.?A\.?|Master(?:\s+of\s+Arts)?)\b/i,
  /\b(?:Ph\.?D\.?|Doctorate)\b/i,
  /\b(?:B\.?Tech|B\.?E\.?|B\.?Eng)\b/i,
  /\b(?:M\.?Tech|M\.?E\.?|M\.?Eng)\b/i,
  /\b(?:Associate|Diploma|Certificate)\b/i,
];

const EXPERIENCE_REGEX = /(\d+)\+?\s*years?\s*(?:of\s*)?(?:experience|exp\.?)/gi;
const YEARS_IN_ROLE_REGEX = /(\d+)\s*(?:years?|yrs?\.?)\s*(?:in|at|as)/gi;
const YEAR_RANGE_REGEX = /(?:20\d{2})\s*[-–—to]+\s*(?:20\d{2}|present|current|now)/gi;
function parseYearRangeYears(text) {
  let total = 0;
  const ranges = text.match(/(20\d{2})\s*[-–—to]+\s*(20\d{2}|present|current|now)/gi);
  if (ranges) {
    const now = new Date().getFullYear();
    for (const r of ranges) {
      const m = r.match(/(20\d{2})\s*[-–—to]+\s*(20\d{2}|present|current|now)/i);
      if (!m) continue;
      const start = parseInt(m[1], 10);
      const end = /present|current|now/i.test(m[2]) ? now : parseInt(m[2], 10);
      if (end >= start) total = Math.max(total, end - start);
    }
  }
  return total;
}

/**
 * Extract candidate name from resume text.
 * Tries: "Name : X", "Full Name: X", "Candidate Name: X" (with optional spaces), then first line that looks like a name.
 * Rejects lines that look like job titles (e.g. "Software Engineer").
 */
function extractName(text) {
  if (!text || typeof text !== 'string') return '';
  const trimmed = text.trim();
  const labelMatch = trimmed.match(NAME_LABEL_REGEX);
  if (labelMatch) {
    const name = labelMatch[1].trim().replace(/\s+/g, ' ');
    if (name.length > 1 && name.length < 80 && !name.includes('@')) return name;
  }
  const lines = trimmed.split(/\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 8)) {
    if (line.length < 3 || line.length > 60) continue;
    if (/@|\.com|\.in|\.org|\d{10}/.test(line)) continue;
    if (JOB_TITLE_KEYWORDS.test(line)) continue;
    const words = line.split(/\s+/).filter((w) => w.length > 0);
    if (words.length >= 2 && words.length <= 5) {
      const looksLikeName = words.every((w) => /^[A-Za-z][A-Za-z.\'-]*$/.test(w));
      if (looksLikeName) return line.replace(/\s+/g, ' ');
    }
  }
  return '';
}

/**
 * Extract first email address from resume text.
 */
function extractEmail(text) {
  if (!text || typeof text !== 'string') return '';
  const m = text.match(EMAIL_REGEX);
  return m ? m[0] : '';
}

/**
 * Extract first mobile/phone number from resume text.
 * Prefers Indian mobile (10 digits, first digit 6–9 after country code). Skips numbers in Fax:/Tel: when a clearer mobile exists.
 */
function extractMobile(text) {
  if (!text || typeof text !== 'string') return '';
  const allPhones = text.match(PHONE_REGEX) || [];
  let best = '';
  for (const raw of allPhones) {
    const cleaned = raw.replace(/[\s.-]/g, '');
    const digitsOnly = cleaned.replace(/\D/g, '');
    const withoutCountry = digitsOnly.replace(/^91/, '');
    if (withoutCountry.length < 10) continue;
    const firstDigit = withoutCountry.length >= 10 ? withoutCountry[withoutCountry.length - 10] : withoutCountry[0];
    const isIndianMobile = /^[6-9]/.test(firstDigit);
    if (isIndianMobile) return raw.trim();
    if (!best) best = raw.trim();
  }
  if (best) {
    const cleaned = best.replace(/[\s.-]/g, '').replace(/^\+?91/, '');
    return cleaned.length >= 10 ? best : '';
  }
  return '';
}

/**
 * Extract skills from text by tokenizing and matching against dictionary + simple phrase scan.
 */
function extractSkills(text) {
  if (!text || typeof text !== 'string') return [];
  const normalized = text.toLowerCase();
  const found = new Map();

  for (const skill of SKILL_DICTIONARY) {
    if (normalized.includes(skill)) {
      found.set(skill, 'secondary');
    }
  }

  const words = normalized.split(/\s+/).filter((w) => w.length > 2);
  for (const skill of SKILL_DICTIONARY) {
    const tokens = skill.split(/\s+/);
    if (tokens.length === 1 && words.includes(skill)) found.set(skill, 'secondary');
  }

  const canonical = new Map();
  for (const [name, category] of found.entries()) {
    const n = canonicalizeSkill(name);
    if (!n) continue;
    canonical.set(n, category);
  }
  return Array.from(canonical.entries()).map(([name, category]) => ({ name, category }));
}

/**
 * Extract total experience years from phrases like "5 years of experience", "3+ years".
 */
function extractExperienceYears(text) {
  if (!text || typeof text !== 'string') return 0;
  let maxYears = 0;

  let m;
  const re1 = new RegExp(EXPERIENCE_REGEX.source, 'gi');
  while ((m = re1.exec(text)) !== null) {
    const y = parseInt(m[1], 10);
    if (y > maxYears) maxYears = y;
  }

  const re2 = new RegExp(YEARS_IN_ROLE_REGEX.source, 'gi');
  while ((m = re2.exec(text)) !== null) {
    const y = parseInt(m[1], 10);
    if (y > maxYears) maxYears = y;
  }

  const rangeYears = parseYearRangeYears(text);
  if (rangeYears > maxYears) maxYears = rangeYears;

  if (maxYears > 0) return maxYears;

  const monthMatch = text.match(/(\d+)\s*\+?\s*years?\s*(\d+)?\s*months?/i);
  if (monthMatch) {
    const years = parseInt(monthMatch[1], 10) + (parseInt(monthMatch[2] || '0', 10) / 12);
    return Math.round(years * 10) / 10;
  }

  if (rangeYears > 0) return rangeYears;
  return 0;
}

/** Normalize degree/field broken by PDF (e.g. "Ba" + "chelor of Engineering" -> "Bachelor of Engineering"). */
function normalizeDegreeField(degree, field) {
  let d = (degree || '').trim();
  let f = (field || '').trim();
  const fix = [
    [/^ba\s*$/i, 'Bachelor', /^chelor\s*/i],
    [/^b\.?\s*$/i, 'B.', /^a\.?\s+/i],
    [/^m\.?\s*$/i, 'M.', /^s\.?\s+/i],
  ];
  for (const [short, full, restPattern] of fix) {
    if (short.test(d) && restPattern.test(f)) {
      d = full;
      f = f.replace(restPattern, '').trim();
      break;
    }
  }
  const collapse = (s) => (s || '').replace(/\s+/g, ' ').trim();
  return { degree: collapse(d), field: collapse(f) };
}

/**
 * Extract education entries: degree + field. Optional institution.
 */
function extractEducation(text) {
  if (!text || typeof text !== 'string') return [];
  const entries = [];
  let lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^Ba\s*$/i.test(lines[i]) && /^chelor\s+/i.test(lines[i + 1])) {
      lines[i] = 'Bachelor ' + lines[i + 1].replace(/^chelor\s*/i, '').trim();
      lines.splice(i + 1, 1);
      i--;
    }
  }
  const combined = text.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pattern of DEGREE_PATTERNS) {
      if (pattern.test(line)) {
        const degreeMatch = line.match(/(B\.?S\.?|B\.?Sc\.?|M\.?S\.?|M\.?Sc\.?|B\.?A\.?|M\.?A\.?|Ph\.?D\.?|B\.?Tech|M\.?Tech|B\.?E\.?|M\.?E\.?|Bachelor|Master|Doctorate|Associate|Diploma|Certificate)[\s\.\-]*(.+?)(?:\s*[,\|]\s*|\s+at\s+|\s*$)/i);
        let degree = degreeMatch ? degreeMatch[1].trim() : line.slice(0, 50);
        let rest = degreeMatch ? degreeMatch[2].trim() : line;
        const fieldMatch = rest.match(/^(.+?)(?:\s*[,\|]\s*|\s+at\s+|\s*-\s*)(.*)$/);
        let field = fieldMatch ? fieldMatch[1].trim() : rest;
        const institution = fieldMatch && fieldMatch[2] ? fieldMatch[2].trim() : (lines[i + 1] && !DEGREE_PATTERNS.some((p) => p.test(lines[i + 1])) ? lines[i + 1] : undefined);
        const normalized = normalizeDegreeField(degree, field);
        if (normalized.degree || normalized.field) {
          entries.push({ degree: normalized.degree, field: normalized.field, institution });
        }
        break;
      }
    }
  }

  if (entries.length === 0) {
    for (const pattern of DEGREE_PATTERNS) {
      const m = combined.match(pattern);
      if (m) entries.push({ degree: m[0].trim().replace(/\s+/g, ' '), field: 'General', institution: undefined });
    }
  }

  return entries;
}

/**
 * Extract a short project title (company/role or first phrase, max ~50 chars).
 */
function shortProjectTitle(line) {
  const maxLen = 50;
  const cleaned = line.replace(/^[\s\-\*•]\s*/, '').trim();
  const beforeComma = cleaned.split(/\s*[,]\s*/)[0].trim();
  if (beforeComma.length <= maxLen && beforeComma.length > 2) return beforeComma;
  const firstPhrase = cleaned.match(/^([^,—\-]+)/);
  const candidate = (firstPhrase ? firstPhrase[1].trim() : cleaned).slice(0, maxLen);
  return candidate.length > 2 ? candidate : cleaned.slice(0, maxLen);
}

/**
 * Extract project-like sections: "Projects", "Experience" bullets with title and description.
 */
function extractProjects(text) {
  if (!text || typeof text !== 'string') return [];
  const projects = [];
  const sections = text.split(/\n\s*(?:Projects?|Experience|Work\s+Experience|Key\s+Projects?)\s*[\:\-]*\s*\n/i);
  if (sections.length < 2) return projects;

  const content = sections.slice(1).join('\n');
  const bullets = content.split(/\n/).map((l) => l.replace(/^[\s\-\*•]\s*/, '').trim()).filter((l) => l.length > 10);

  for (let i = 0; i < Math.min(bullets.length, 10); i++) {
    const line = bullets[i];
    const title = shortProjectTitle(line);
    const description = line.slice(0, 500);
    const techs = SKILL_DICTIONARY.filter((t) => description.toLowerCase().includes(t));
    projects.push({ title, description, technologies: techs });
  }

  return projects;
}

/**
 * Extract role keywords: job titles or "Experience as X" phrases.
 */
function extractRoleKeywords(text) {
  if (!text || typeof text !== 'string') return [];
  const keywords = [];
  const asMatch = text.matchAll(/(?:as|role|position|title)[\s:]+([A-Za-z\s]+(?:Engineer|Developer|Manager|Analyst|Lead|Architect))/gi);
  for (const m of asMatch) keywords.push(m[1].trim());
  const lines = text.split(/\n/);
  for (const line of lines) {
    if (/^(?:Software|Senior|Staff|Principal|Junior)\s+.+/.test(line) || /\b(Engineer|Developer|Manager)\b/.test(line)) {
      keywords.push(line.trim().slice(0, 80));
    }
  }
  return [...new Set(keywords)].slice(0, 20).map((k) => k.toLowerCase().trim());
}

/**
 * Run all extractors and return extracted object for resume.extracted.
 */
function extractFromRawText(rawText) {
  return {
    skills: extractSkills(rawText),
    experienceYears: extractExperienceYears(rawText),
    education: extractEducation(rawText),
    projects: extractProjects(rawText),
    roleKeywords: extractRoleKeywords(rawText),
  };
}

module.exports = {
  extractFromRawText,
  extractName,
  extractEmail,
  extractMobile,
  extractSkills,
  extractExperienceYears,
  extractEducation,
  extractProjects,
  extractRoleKeywords,
};
