const stringSimilarity = require('string-similarity');
const { SIMILARITY_THRESHOLD, DEFAULT_WEIGHTS } = require('../config/weights');

function normalize(str) {
  return (str || '').toLowerCase().trim();
}

/** Skill equivalents so "JS" matches "JavaScript", "Node" matches "Node.js", etc. */
const SKILL_SYNONYMS = {
  js: ['javascript'],
  javascript: ['js'],
  node: ['node.js', 'nodejs'],
  'node.js': ['node', 'nodejs'],
  nodejs: ['node', 'node.js'],
  react: ['reactjs', 'react.js'],
  reactjs: ['react', 'react.js'],
  'react.js': ['react', 'reactjs'],
  vue: ['vuejs', 'vue.js'],
  vuejs: ['vue'],
  angular: ['angularjs', 'angular.js'],
  angularjs: ['angular'],
  'rest api': ['rest', 'api', 'restful', 'rest apis'],
  rest: ['rest api', 'restful', 'api'],
  api: ['rest api', 'apis'],
  apis: ['api', 'rest api'],
  html5: ['html'],
  css3: ['css'],
  ml: ['machine learning'],
  'machine learning': ['ml'],
  ai: ['artificial intelligence', 'machine learning'],
  db: ['database', 'databases'],
  sql: ['mysql', 'postgresql', 'sql server'],
  bs: ['b.s.', 'bachelor', 'bachelor of science'],
  ms: ['m.s.', 'master', 'master of science'],
  be: ['b.e.', 'b.tech', 'bachelor of engineering'],
  btech: ['b.tech', 'b.e.', 'bachelor of engineering'],
  kubernetes: ['k8s', 'kube'],
  k8s: ['kubernetes', 'kube'],
  'google cloud': ['gcp', 'google cloud platform'],
  gcp: ['google cloud', 'google cloud platform'],
  docker: ['containers', 'containerization'],
  terraform: ['iac', 'infrastructure as code'],
  redis: ['redis cache', 'redis db'],
  graphql: ['gql'],
  microservices: ['micro services', 'microservice'],
};

function expandWithSynonyms(term) {
  const n = normalize(term);
  const list = [n];
  if (SKILL_SYNONYMS[n]) list.push(...SKILL_SYNONYMS[n].map(normalize));
  return list;
}

/** If resume has few extracted skills, check rawText for required terms (improves accuracy). */
function candidateStringsWithRawFallback(resumeItems, rawText, requiredList) {
  const fromExtract = (resumeItems || []).map((r) =>
    typeof r === 'string' ? normalize(r) : normalize(r.name)
  );
  if (fromExtract.length >= 3 || !rawText || typeof rawText !== 'string') return fromExtract;
  const raw = normalize(rawText);
  const extra = new Set(fromExtract);
  for (const req of requiredList || []) {
    const variants = expandWithSynonyms(req);
    for (const v of variants) {
      if (v.length < 2) continue;
      if (raw.includes(v)) extra.add(v);
    }
  }
  return Array.from(extra);
}

/**
 * Score 0-1: match required items against candidate items using fuzzy similarity + synonyms.
 * resumeItems: array of { name: string } or strings.
 * When job has no requirements, return 0 so empty-JD jobs don't get 100% for everyone.
 */
function skillMatchScore(requiredList, resumeItems, rawText) {
  if (!requiredList || requiredList.length === 0) return 0;
  const candidateStrings = candidateStringsWithRawFallback(resumeItems, rawText, requiredList);
  if (candidateStrings.length === 0) return 0;

  let total = 0;
  for (const req of requiredList) {
    const reqNorm = normalize(req);
    const variants = expandWithSynonyms(req);
    const best = candidateStrings.reduce((curBest, cand) => {
      for (const v of variants) {
        if (cand.includes(v) || v.includes(cand)) return Math.max(curBest, 0.95);
      }
      if (cand.includes(reqNorm) || reqNorm.includes(cand)) return Math.max(curBest, 0.95);
      let s = stringSimilarity.compareTwoStrings(reqNorm, cand);
      for (const v of variants) {
        s = Math.max(s, stringSimilarity.compareTwoStrings(v, cand));
      }
      return Math.max(curBest, s);
    }, 0);
    total += best >= SIMILARITY_THRESHOLD ? 1 : best;
  }
  return total / requiredList.length;
}

/** Education equivalents: job "BS" should match resume "Bachelor of Science", etc. */
const EDUCATION_EQUIVALENTS = {
  bs: ['b.s.', 'bachelor', 'bachelor of science', 'bsc', 'b.sc'],
  'b.s.': ['bs', 'bachelor', 'bachelor of science'],
  bachelor: ['bs', 'b.s.', 'bachelor of science', 'bachelor of arts', 'bachelor of engineering'],
  ms: ['m.s.', 'master', 'master of science', 'msc', 'm.sc'],
  'm.s.': ['ms', 'master', 'master of science'],
  master: ['ms', 'm.s.', 'master of science', 'master of arts'],
  'b.tech': ['btech', 'b.e.', 'be', 'bachelor of engineering', 'b.eng'],
  'b.e.': ['be', 'b.tech', 'bachelor of engineering'],
  'm.tech': ['mtech', 'm.e.', 'master of engineering'],
  'computer science': ['cs', 'computing', 'software engineering', 'it'],
  cs: ['computer science', 'computing', 'it'],
  engineering: ['eng', 'engineer', 'b.tech', 'b.e.', 'be'],
  it: ['information technology', 'computer science', 'cs'],
};

function expandEducationVariants(term) {
  const n = normalize(term);
  const list = [n];
  if (EDUCATION_EQUIVALENTS[n]) list.push(...EDUCATION_EQUIVALENTS[n].map(normalize));
  return list;
}

/**
 * Score 0-1: education requirements vs resume education (degree + field).
 * When job has no requirements, return 0. Uses equivalence terms for better accuracy.
 */
function educationMatchScore(requiredEducation, resumeEducation) {
  if (!requiredEducation || requiredEducation.length === 0) return 0;
  const resumeEntries = (resumeEducation || []).map(
    (e) => normalize([e.degree, e.field].filter(Boolean).join(' '))
  );
  if (resumeEntries.length === 0) return 0;

  let total = 0;
  for (const req of requiredEducation) {
    const reqNorm = normalize(req);
    const variants = expandEducationVariants(req);
    const best = resumeEntries.reduce((curBest, cand) => {
      for (const v of variants) {
        if (cand.includes(v) || v.includes(cand)) return Math.max(curBest, 0.95);
      }
      if (cand.includes(reqNorm) || reqNorm.includes(cand)) return Math.max(curBest, 0.95);
      let s = stringSimilarity.compareTwoStrings(reqNorm, cand);
      for (const v of variants) {
        s = Math.max(s, stringSimilarity.compareTwoStrings(v, cand));
      }
      return Math.max(curBest, s);
    }, 0);
    total += best >= SIMILARITY_THRESHOLD ? 1 : best;
  }
  return total / requiredEducation.length;
}

/**
 * Score 0-1: job skills/keywords vs project descriptions and technologies.
 * Uses skill synonyms so "JS" matches "JavaScript" in project text.
 */
function projectsMatchScore(jobRequirements, resumeProjects) {
  const keywords = [
    ...(jobRequirements.coreSkills || []),
    ...(jobRequirements.secondarySkills || []),
    ...(jobRequirements.roleKeywords || []),
  ].map(normalize);
  if (keywords.length === 0) return 0;
  const projects = resumeProjects || [];
  if (projects.length === 0) return 0;

  const projectTexts = projects.flatMap((p) => {
    const parts = [p.title || '', p.description || '', ...(p.technologies || [])];
    return parts.filter(Boolean).map(normalize);
  });

  let total = 0;
  for (const kw of keywords) {
    const variants = expandWithSynonyms(kw);
    const best = projectTexts.reduce((best, text) => {
      for (const v of variants) {
        if (text.includes(v) || v.includes(text)) return Math.max(best, 0.9);
      }
      if (text.includes(kw) || kw.includes(text)) return Math.max(best, 0.9);
      const s = stringSimilarity.compareTwoStrings(kw, text);
      if (s > best) return s;
      for (const v of variants) {
        const sv = stringSimilarity.compareTwoStrings(v, text);
        if (sv > best) return sv;
      }
      return best;
    }, 0);
    total += best >= SIMILARITY_THRESHOLD ? 1 : best;
  }
  return total / keywords.length;
}

/**
 * Experience score 0-1: min(1, resumeYears / requiredMinYears).
 * If no minimum required, return 0 so empty-JD jobs don't get 100%.
 */
function experienceScore(resumeYears, minRequiredYears) {
  if (minRequiredYears == null || minRequiredYears <= 0) return 0;
  if (resumeYears == null || resumeYears < 0) return 0;
  return Math.min(1, resumeYears / minRequiredYears);
}

/**
 * Compute weighted match between one resume and one job.
 * @param {Object} resume - Resume doc with extracted.*
 * @param {Object} job - Job doc with requirements and getWeights()
 * @param {Object} [weights] - Optional override (e.g. from job.getWeights())
 * @returns {{ score: number, breakdown: { core, secondary, experience, projects, education } }}
 */
function computeMatch(resume, job, weights) {
  const w = weights || (typeof job.getWeights === 'function' ? job.getWeights() : {}) || {};
  const effective = {
    coreSkills: w.coreSkills ?? DEFAULT_WEIGHTS.coreSkills,
    secondarySkills: w.secondarySkills ?? DEFAULT_WEIGHTS.secondarySkills,
    experience: w.experience ?? DEFAULT_WEIGHTS.experience,
    projects: w.projects ?? DEFAULT_WEIGHTS.projects,
    education: w.education ?? DEFAULT_WEIGHTS.education,
  };
  const req = job.requirements || {};
  const ext = resume.extracted || {};
  const rawText = resume.rawText || '';

  const core = skillMatchScore(req.coreSkills, ext.skills, rawText);
  const secondary = skillMatchScore(req.secondarySkills, ext.skills, rawText);
  const experience = experienceScore(ext.experienceYears, req.minExperienceYears);
  let projects = projectsMatchScore(req, ext.projects);
  if (projects === 0 && (!ext.projects || ext.projects.length === 0) && (req.coreSkills?.length || req.secondarySkills?.length)) {
    projects = (core + secondary) / 2;
  }
  const education = educationMatchScore(req.education, ext.education);

  const score =
    effective.coreSkills * core +
    effective.secondarySkills * secondary +
    effective.experience * experience +
    effective.projects * projects +
    effective.education * education;

  const breakdown = { core, secondary, experience, projects, education };
  const score0To100 = Math.round(score * 100);

  return { score: score0To100, breakdown };
}

module.exports = {
  computeMatch,
  skillMatchScore,
  educationMatchScore,
  projectsMatchScore,
  experienceScore,
};
