#!/bin/bash
# Draait alle tests. Nodig: node en Playwright met Chromium (require('playwright') moet werken).
# De groepsbeheer-tests zoeken de repo groepsbeheer naast deze repo (of zet GROEPSBEHEER=/pad/naar/groepsbeheer).
cd "$(dirname "$0")"; mkdir -p uit
fout=0
# Versienummer: "versie N" onderaan index.html en perceelkaart-vN in sw.js moeten gelijk zijn (anders krijgen geïnstalleerde apps de update niet of verwarrend)
vi=$(grep -o 'id="voetVersie">versie [0-9]*' ../index.html | grep -o '[0-9]*$'); vs=$(grep -o 'perceelkaart-v[0-9]*' ../sw.js | head -1 | grep -o '[0-9]*$')
if [ -n "$vi" ] && [ "$vi" = "$vs" ]; then echo "goed   versie $vi (index.html = sw.js)"; else echo "FOUT   versie: index.html zegt '$vi', sw.js zegt '$vs'"; fout=$((fout+1)); fi
for t in t-groepscript.js e2e-*.js; do
  if [[ "$t" == *groepsbeheer* || "$t" == e2e-beheer.js ]] && [ ! -d "${GROEPSBEHEER:-../../groepsbeheer}" ]; then echo "overgeslagen $t (geen groepsbeheer-repo)"; continue; fi
  uit=$(timeout 300 node "$t" 2>&1)
  if echo "$uit" | tail -1 | grep -q "alles goed"; then echo "goed   $t"; else echo "FOUT   $t"; echo "$uit" | grep -E "FOUT|PAGEERROR|Error" | head -5 | sed 's/^/         /'; fout=$((fout+1)); fi
done
echo; [ $fout = 0 ] && echo "Alle tests goed." || echo "$fout test(s) fout."
exit $fout
