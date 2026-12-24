# Tests

Automatische tests voor de Perceelkaart. Ze draaien de echte `index.html` in Chromium (Playwright) via een nep-adres
`https://app/…`; internet is niet nodig. Het groepsscript (`groep/apps-script.gs`) wordt in Node nagebootst
(`groep-harness.js`), dus er gaat niks naar de echte Google Sheet.

## Draaien

```
tests/alles.sh            # alles, met per test goed/FOUT
node tests/e2e-band.js    # één test
```

Nodig: Node en Playwright met Chromium (`require('playwright')` moet werken).
De groepsbeheer-tests (`e2e-beheer.js`, `e2e-groepsbeheer.js`) hebben de repo `groepsbeheer` naast deze repo nodig
(of `GROEPSBEHEER=/pad/naar/groepsbeheer`); zonder die repo worden ze overgeslagen.
Schermafdrukken en downloads komen in `tests/uit/` (niet in git).
`e2e-zoekadres.js` bootst de PDOK Locatieserver na; met `ECHT_PDOK=1` vraagt hij het echt aan api.pdok.nl (dan wel internet nodig).

## Regels

- Alleen verzonnen percelen, namen, adressen en codes. Geen klantgegevens, tekeningen, USB-sticks of echte groepscodes.
- Na een wijziging aan een onderdeel: de tests van dat onderdeel draaien (of alles), en een test erbij voor iets nieuws.

## Op GitHub

`.github/workflows/pages.yml` draait bij elke push naar main `alles.sh` (met de groepsbeheer-repo erbij) en publiceert de site
pas als alles goed is. Dat werkt alleen met Settings → Pages → Source = "GitHub Actions"; anders draaien alleen de tests.
`alles.sh` controleert ook dat "versie N" in index.html en perceelkaart-vN in sw.js gelijk zijn.

## Wat test wat (globaal)

- Veiligheid (niks kwijtraken): `e2e-veilig` (database niet open → geen groepSync, VEEL_WEG beide kanten, overzetting naar IndexedDB met reserve, back-up maken/terugzetten, back-up zonder groep: in de groep blijven en de groep gaat voor)
- Groep: `t-groepscript` (script zelf), `e2e-dubbel`, `e2e-beheer`, `e2e-groepsbeheer`, `e2e-uitnodiging`, `e2e-erf`
- AB-lijnen: `e2e-trekker`, `e2e-trekklant`, `e2e-meerboeren`, `e2e-trekperceel`, `e2e-bocht`, `e2e-randpas`, `e2e-randsamen`, `e2e-stuk`, `e2e-opzij`, `e2e-knel`,
  `e2e-machines`, `e2e-band`, `e2e-uitleg`, `e2e-usb`, `e2e-lengte`, `e2e-eenveld`, `e2e-muisab`, `e2e-fotorichting`, `e2e-vleugel`, `e2e-meet`, `e2e-valtra`, `e2e-ablabels`, `e2e-wegveld`
- Rekensommen: `e2e-reken` (water: strook vanaf de insteek in perceel.js, bufferstrook 3/1/0,5 m en netto in de lijst; meten: zakken zaad; bemesten: grenzen 50 l/ha en 200 m³/ha)
- Overig: `e2e-menu`, `e2e-namenzoek`, `e2e-zoekadres`, `e2e-keuze`, `e2e-combi`, `e2e-wisselref`, `e2e-perceelwa`, `e2e-lochulp`
