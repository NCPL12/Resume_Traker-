/**
 * Shared skill canonicalization for JD parsing and resume matching.
 * Keeps terms consistent across extractors and scoring.
 */

const SKILL_ALIASES = {
  javascript: ['js', 'java script'],
  typescript: ['ts'],
  'node.js': ['node', 'nodejs'],
  react: ['reactjs', 'react.js'],
  vue: ['vuejs', 'vue.js'],
  angular: ['angularjs', 'angular.js'],
  'rest api': ['rest', 'restful', 'rest apis', 'apis', 'api'],
  graphql: ['gql'],
  'c#': ['csharp', '.net', 'dotnet'],
  sql: ['mysql', 'postgres', 'postgresql', 'sql server'],
  mongodb: ['mongo', 'mongo db'],
  aws: ['amazon web services'],
  kubernetes: ['k8s', 'kube'],
  docker: ['containerization', 'containers'],
  'google cloud': ['gcp', 'google cloud platform'],
  'ci/cd': ['cicd', 'continuous integration', 'continuous delivery'],
  'machine learning': ['ml'],
  'data science': ['ds'],
  jwt: ['json web token', 'json web tokens'],
  oauth: ['oauth2', 'open authorization'],
  websocket: ['websockets'],
};

function normalizeText(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[^\w+#./\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const aliasToCanonical = (() => {
  const map = new Map();
  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    map.set(normalizeText(canonical), canonical);
    for (const alias of aliases) map.set(normalizeText(alias), canonical);
  }
  return map;
})();

function canonicalizeSkill(term) {
  const n = normalizeText(term);
  if (!n) return '';
  return aliasToCanonical.get(n) || n;
}

function expandSkillVariants(term) {
  const canonical = canonicalizeSkill(term);
  if (!canonical) return [];
  const variants = new Set([canonical]);
  for (const [c, aliases] of Object.entries(SKILL_ALIASES)) {
    if (c === canonical) {
      aliases.forEach((a) => variants.add(normalizeText(a)));
      break;
    }
  }
  return Array.from(variants);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Match a term as full phrase in text. Handles symbols (e.g. c#) safely.
 */
function textHasTerm(text, term) {
  const source = normalizeText(text);
  const t = normalizeText(term);
  if (!source || !t) return false;
  const re = new RegExp(`(^|\\s)${escapeRegExp(t)}(?=\\s|$)`, 'i');
  return re.test(source);
}

module.exports = {
  SKILL_ALIASES,
  canonicalizeSkill,
  expandSkillVariants,
  normalizeText,
  textHasTerm,
};
