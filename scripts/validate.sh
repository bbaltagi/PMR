#!/bin/sh
# Preuve qu'un changement ne casse pas la page.
# Chaque module JavaScript doit se compiler (syntaxe valide, imports résolus),
# et la suite de tests doit passer quand le dépôt en contient une.
# Commande unique : lancée par la factory avant de fusionner, en intégration continue, et à la main.
# Se lance depuis la racine du dépôt avec : sh scripts/validate.sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for f in js/*.js; do bun build "$f" --target browser --outdir "$out" >/dev/null; done
if ls tests/*.test.js >/dev/null 2>&1; then bun test tests >/dev/null; fi
