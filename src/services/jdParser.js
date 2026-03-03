/**
 * Parse Job Description (JD) text to extract requirements for matching.
 * Used when user uploads a JD file so the job gets requirements automatically.
 */

const SKILL_DICTIONARY = [
  'JavaScript', 'TypeScript', 'Node.js', 'React', 'Vue', 'Angular', 'Python', 'Java', 'C#', 'Go', 'Rust',
  'REST', 'REST APIs', 'API', 'GraphQL', 'SQL', 'MongoDB', 'PostgreSQL', 'Redis', 'AWS', 'Docker', 'Kubernetes',
  'Git', 'CI/CD', 'Agile', 'Scrum', 'Linux', 'HTML', 'CSS', 'Express', 'Fastify', 'Next.js', 'Redux',
  'Machine Learning', 'Data Science', 'TensorFlow', 'PyTorch', 'Testing', 'Jest', 'Mocha', 'TDD',
  'REST APIs', 'RESTful', 'Microservices', 'OOP', 'Data Structures', 'Algorithms', 'REST API',
];

const DEGREE_TERMS = [
  'B.S.', 'BS', 'B.Sc', 'Bachelor', 'M.S.', 'MS', 'M.Sc', 'Master', 'PhD', 'Ph.D', 'B.Tech', 'M.Tech',
  'B.E.', 'M.E.', 'B.A.', 'M.A.', 'Associate', 'Diploma', 'Certificate', 'Computer Science', 'CS',
  'Engineering', 'Information Technology', 'IT',
];

function normalize(str) {
  return (str || '').toLowerCase().trim();
}

/**
 * Extract skills mentioned in JD text. Prefer text under "Requirements", "Must have", "Skills".
 */
function extractSkillsFromJD(text) {
  if (!text || typeof text !== 'string') return { core: [], secondary: [] };
  const normalized = text.toLowerCase();
  const fullText = normalized;

  // Prefer section after "requirements", "must have", "skills required", "qualifications"
  const sectionRegex = /(?:requirements?|must\s+have|skills?\s*(?:required|needed)?|qualifications?|key\s+skills?)[\s:]*([\s\S]*?)(?=\n\s*\n|\n[A-Z][a-z\s]+:|\n\*\s|\n-\s|\n•|$)/gi;
  let sectionText = fullText;
  const sections = [];
  let match;
  while ((match = sectionRegex.exec(text)) !== null) {
    sections.push(match[1].toLowerCase());
  }
  if (sections.length > 0) sectionText = sections.join(' ');

  const found = new Set();
  for (const skill of SKILL_DICTIONARY) {
    const skillLower = normalize(skill);
    if (skillLower.length < 2) continue;
    if (sectionText.includes(skillLower) || fullText.includes(skillLower)) {
      found.add(skill);
    }
  }

  const arr = Array.from(found);
  const core = arr.slice(0, Math.ceil(arr.length / 2) + 2);
  const secondary = arr.filter((s) => !core.includes(s));
  return { core, secondary };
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
      const y = parseInt(match[1], 10);
      if (y > maxYears) maxYears = y;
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
 * Extract role/title keywords from JD (e.g. "Senior Developer", "Backend Engineer").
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
      keywords.push(match[1].trim());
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
