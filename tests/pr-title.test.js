import { spawnSync } from 'node:child_process';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { CONVENTIONAL_TYPES, checkPrTitle } from '../scripts/check-pr-title.js';

const SCRIPT_PATH = fileURLToPath(new URL('../scripts/check-pr-title.js', import.meta.url));

function runCli(env) {
  return spawnSync(process.execPath, [SCRIPT_PATH], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  });
}

describe('checkPrTitle', () => {
  test('accepts every Conventional Commit type configured in release-please-config.json', () => {
    for (const type of CONVENTIONAL_TYPES) {
      assert.deepEqual(checkPrTitle(`${type}: mettre à jour le dépôt`), { ok: true });
    }
  });

  test('accepts an optional scope in French or English and a breaking change bang', () => {
    assert.deepEqual(
      checkPrTitle('fix(carte): corriger la boussole sur Chrome mobile et tourner à deux doigts'),
      { ok: true }
    );
    assert.deepEqual(
      checkPrTitle('feat(accessibilité)!: remplacer les raccourcis clavier de la liste'),
      { ok: true }
    );
    assert.deepEqual(checkPrTitle('fix!: supprimer les anciens paramètres de lien partagé'), { ok: true });
    assert.deepEqual(checkPrTitle('chore(main): release 1.1.0'), { ok: true });
  });

  test('rejects an empty, missing or multi-line title', () => {
    assert.equal(checkPrTitle('').ok, false);
    assert.equal(checkPrTitle('   ').ok, false);
    assert.equal(checkPrTitle(undefined).ok, false);
    assert.equal(checkPrTitle('fix: première ligne\ndeuxième ligne').ok, false);
  });

  test('rejects French titles without a Conventional Commit prefix or with a space before the colon', () => {
    assert.equal(
      checkPrTitle('Carte : orienter la carte dans le sens de déplacement (bouton boussole)').ok,
      false
    );
    assert.equal(checkPrTitle('fix : corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix(carte) : corriger la boussole').ok, false);
    assert.equal(checkPrTitle('Revert "fix(carte): corriger la boussole"').ok, false);
  });

  test('rejects unknown or capitalized types that release-please would ignore', () => {
    const unknown = checkPrTitle('carte: orienter la carte dans le sens de déplacement');
    assert.equal(unknown.ok, false);
    assert.match(unknown.message, /non configuré/);
    assert.equal(checkPrTitle('feature: ajouter un bouton boussole').ok, false);
    assert.equal(checkPrTitle('Feat: ajouter un bouton boussole').ok, false);
  });

  test('rejects malformed scopes and missing or untrimmed descriptions', () => {
    assert.equal(checkPrTitle('fix(): corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix( ): corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix( carte ): corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix(a(b)): corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix:corriger la boussole').ok, false);
    assert.equal(checkPrTitle('fix: ').ok, false);
    assert.equal(checkPrTitle('fix:  double espace').ok, false);
    assert.equal(checkPrTitle('fix: espace final ').ok, false);
  });

  test('exits with 0 for a compliant PR_TITLE and 1 with an explanation otherwise', () => {
    const valid = runCli({ PR_TITLE: 'feat(carte): orienter la carte dans le sens de déplacement' });
    assert.equal(valid.status, 0);
    assert.equal(valid.stderr, '');

    const invalid = runCli({ PR_TITLE: 'Carte : orienter la carte dans le sens de déplacement' });
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /non conforme/);

    const missing = runCli({});
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /manquant ou vide/);
  });
});
