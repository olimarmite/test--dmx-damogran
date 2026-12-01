#!/bin/sh
# Lance tous les tests : unitaires (Python, bibliotheque standard), sortie Art-Net, interface (Chromium via Playwright).
# Les tests d'interface demandent Node.js et Playwright (outils de developpement : l'application n'en a pas besoin).
#   NODE_PATH=$(npm root -g) ./tests/run.sh          tout
#   ./tests/run.sh unit                                 seulement Python
cd "$(dirname "$0")/.." || exit 1
set -e
python3 -m unittest discover -s tests -p 'test_*.py' -v
python3 tests/artnet_golden.py
[ "$1" = "unit" ] && exit 0
for t in tests/ui/*.test.js; do echo "== $t"; node "$t"; done
echo "Tout est vert."
