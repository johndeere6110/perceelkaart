#!/bin/bash
# Draait alle tests. Nodig: node en Playwright met Chromium (require('playwright') moet werken).
# De groepsbeheer-tests zoeken de repo groepsbeheer naast deze repo (of zet GROEPSBEHEER=/pad/naar/groepsbeheer).
cd "$(dirname "$0")"; mkdir -p uit
fout=0
for t in t-groepscript.js e2e-*.js; do
  if [[ "$t" == *groepsbeheer* || "$t" == e2e-beheer.js ]] && [ ! -d "${GROEPSBEHEER:-../../groepsbeheer}" ]; then echo "overgeslagen $t (geen groepsbeheer-repo)"; continue; fi
  uit=$(timeout 300 node "$t" 2>&1)
  if echo "$uit" | tail -1 | grep -q "alles goed"; then echo "goed   $t"; else echo "FOUT   $t"; echo "$uit" | grep -E "FOUT|PAGEERROR|Error" | head -5 | sed 's/^/         /'; fout=$((fout+1)); fi
done
echo; [ $fout = 0 ] && echo "Alle tests goed." || echo "$fout test(s) fout."
exit $fout
