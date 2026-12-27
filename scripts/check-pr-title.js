import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const releaseConfig = JSON.parse(
  readFileSync(new URL('../release-please-config.json', import.meta.url), 'utf8')
);

// Shared with release-please-config.json (release-please's filterCommits is case-sensitive).
export const CONVENTIONAL_TYPES = releaseConfig['changelog-sections'].map((section) => section.type);

const HEADER_PATTERN = /^([a-z]+)(?:\(([^()]+)\))?(!)?: (.*)$/;
const FORMAT_HINT =
  `Format attendu : <type>[(portée)][!]: <description> (sans espace avant « : »).\n` +
  `Types reconnus : ${CONVENTIONAL_TYPES.join(', ')}.\n` +
  `Exemple : fix(carte): corriger la boussole sur Chrome mobile`;

export function checkPrTitle(title) {
  if (typeof title !== 'string' || title.trim() === '') {
    return { ok: false, message: `Titre de pull request manquant ou vide.\n${FORMAT_HINT}` };
  }
  if (/[\r\n]/.test(title)) {
    return { ok: false, message: `Le titre de la pull request doit tenir sur une seule ligne.\n${FORMAT_HINT}` };
  }

  const match = HEADER_PATTERN.exec(title);
  if (!match) {
    return { ok: false, message: `Titre de pull request non conforme : « ${title} ».\n${FORMAT_HINT}` };
  }

  const [, type, scope, , description] = match;
  if (!CONVENTIONAL_TYPES.includes(type)) {
    return {
      ok: false,
      message: `Type Conventional Commits « ${type} » non configuré dans release-please-config.json.\n${FORMAT_HINT}`,
    };
  }
  if (scope !== undefined && (scope.trim() === '' || scope !== scope.trim())) {
    return {
      ok: false,
      message: `La portée « (${scope}) » ne doit être ni vide ni entourée d'espaces.\n${FORMAT_HINT}`,
    };
  }
  if (description.trim() === '' || description !== description.trim()) {
    return {
      ok: false,
      message: `La description après « : » ne doit être ni vide ni entourée d'espaces.\n${FORMAT_HINT}`,
    };
  }

  return { ok: true };
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  const result = checkPrTitle(process.env.PR_TITLE ?? process.argv[2]);
  if (!result.ok) {
    console.error(result.message);
    process.exitCode = 1;
  }
}
