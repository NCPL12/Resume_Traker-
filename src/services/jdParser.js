/**
 * Parse Job Description (JD) text to extract requirements for matching.
 * Used when user uploads a JD file so the job gets requirements automatically.
 */

const { canonicalizeSkill, expandSkillVariants, normalizeText, textHasTerm } = require('./skillOntology');

const SKILL_DICTIONARY = [
  'JavaScript', 'TypeScript', 'Node.js', 'React', 'Vue', 'Angular', 'Python', 'Java', 'C#', 'Go', 'Rust',
  'REST', 'REST APIs', 'API', 'GraphQL', 'SQL', 'MongoDB', 'PostgreSQL', 'Redis', 'AWS', 'Docker', 'Kubernetes',
  'Git', 'CI/CD', 'Agile', 'Scrum', 'Linux', 'HTML', 'CSS', 'Express', 'Fastify', 'Next.js', 'Redux',
  'Machine Learning', 'Data Science', 'TensorFlow', 'PyTorch', 'Testing', 'Jest', 'Mocha', 'TDD',
  'RESTful', 'Microservices', 'OOP', 'Data Structures', 'Algorithms', 'Terraform', 'Kafka',
];

const DEGREE_TERMS = [
  'B.S.', 'BS', 'B.Sc', 'Bachelor', 'M.S.', 'MS', 'M.Sc', 'Master', 'PhD', 'Ph.D', 'B.Tech', 'M.Tech',
  'B.E.', 'M.E.', 'B.A.', 'M.A.', 'Associate', 'Diploma', 'Certificate', 'Computer Science', 'CS',
  'Engineering', 'Information Technology', 'IT',
];

function toCanonicalSkillList(skills) {
  const seen = new Set();
  const out = [];
  for (const skill of skills || []) {
    const canonical = canonicalizeSkill(skill);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  return out;
}

function collectSkillHits(text) {
  const source = normalizeText(text);
  const hits = new Map();
  for (const skill of SKILL_DICTIONARY) {
    const canonical = canonicalizeSkill(skill);
    const variants = expandSkillVariants(canonical);
    for (const variant of variants) {
      if (variant.length < 2) continue;
      if (textHasTerm(source, variant)) {
        hits.set(canonical, (hits.get(canonical) || 0) + 1);
        break;
      }
    }
  }
  return hits;
}

/**
 * Extract skills from JD using required/preferred sections and fallback to full text.
 */
function extractSkillsFromJD(text) {
  if (!text || typeof text !== 'string') return { core: [], secondary: [] };
  const source = normalizeText(text);

  const mustHaveRegex = /(?:must\s*have|required|mandatory|minimum\s+requirements?|essential\s+skills?)[\s:]*([\s\S]*?)(?=\n\s*\n|\n[A-Z][a-z\s]+:|$)/gi;
  const niceToHaveRegex = /(?:good\s*to\s*have|preferred|nice\s*to\s*have|bonus|plus)[\s:]*([\s\S]*?)(?=\n\s*\n|\n[A-Z][a-z\s]+:|$)/gi;

  const mustSections = [];
  const niceSections = [];
  let match;
  while ((match = mustHaveRegex.exec(text)) !== null) mustSections.push(match[1]);
  while ((match = niceToHaveRegex.exec(text)) !== null) niceSections.push(match[1]);

  const mustHits = collectSkillHits(mustSections.join('\n'));
  const niceHits = collectSkillHits(niceSections.join('\n'));
  const allHits = collectSkillHits(source);

  const core = new Set();
  const secondary = new Set();

  for (const skill of mustHits.keys()) core.add(skill);
  for (const skill of niceHits.keys()) {
    if (!core.has(skill)) secondary.add(skill);
  }

  const rankedAll = Array.from(allHits.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([skill]) => skill);

  if (core.size < 3) {
    for (const skill of rankedAll) {
      if (core.size >= 6) break;
      core.add(skill);
    }
  }
  for (const skill of rankedAll) {
    if (secondary.size >= 8) break;
    if (!core.has(skill)) secondary.add(skill);
  }

  return {
    core: toCanonicalSkillList(Array.from(core)),
    secondary: toCanonicalSkillList(Array.from(secondary)),
  };
}

/**
 * Extract minimum years of experience from JD.
 */
function extractExperienceFromJD(text) {
  if (!text || typeof text !== 'string') return 0;
  const patterns = [
    /(\d+)\+?\s*years?\s*(?:of\s*)?(?:experience|exp\.?)/gi,
    /(?:experience|exp\.?)\s*[:\s]*(\d+)\+?\s*years?/gi,
    /(\d+)\s*-\s*\d+\s*years?\s*experience/gi,
    /minimum\s*(?:of\s*)?(\d+)\s*years?/gi,
  ];
  let maxYears = 0;
  for (const re of patterns) {
    let match;
    while ((match = re.exec(text)) !== null) {
      const years = parseInt(match[1], 10);
      if (years > maxYears) maxYears = years;
    }
  }
  return maxYears;
}

/**
 * Extract education requirements from JD.
 */
function extractEducationFromJD(text) {
  if (!text || typeof text !== 'string') return [];
  const normalized = text.toLowerCase();
  const found = new Set();
  for (const term of DEGREE_TERMS) {
    if (normalized.includes(term.toLowerCase())) found.add(term);
  }
  if (found.has('Bachelor') || found.has('BS') || found.has('B.S.')) found.add('BS Computer Science');
  if (found.has('Master') || found.has('MS') || found.has('M.S.')) found.add('MS');
  return Array.from(found).slice(0, 10);
}

/**
 * Extract role/title keywords from JD (e.g. "senior backend engineer").
 */
function extractRoleKeywordsFromJD(text) {
  if (!text || typeof text !== 'string') return [];
  const keywords = [];
  const rolePatterns = [
    /(?:position|role|title)\s*[:\s]+([A-Za-z\s]+(?:Engineer|Developer|Manager|Analyst|Lead|Architect|Designer))/gi,
    /(?:looking\s+for|we\s+need)\s+(?:a\s+)?([A-Za-z\s]+(?:Engineer|Developer|Manager))/gi,
    /(Senior|Junior|Staff|Principal)\s+[A-Za-z\s]+(?:Engineer|Developer)/gi,
  ];
  for (const re of rolePatterns) {
    let match;
    while ((match = re.exec(text)) !== null) {
      keywords.push(normalizeText(match[1]));
    }
  }
  return [...new Set(keywords)].slice(0, 8);
}

/**
 * Parse JD raw text into job requirements object.
 */
function parseJDToRequirements(text) {
  const skills = extractSkillsFromJD(text);
  const minExperienceYears = extractExperienceFromJD(text);
  const education = extractEducationFromJD(text);
  const roleKeywords = extractRoleKeywordsFromJD(text);

  return {
    coreSkills: skills.core,
    secondarySkills: skills.secondary,
    minExperienceYears,
    education,
    roleKeywords,
  };
}

module.exports = {
  parseJDToRequirements,
  extractSkillsFromJD,
  extractExperienceFromJD,
  extractEducationFromJD,
};
