# Perceelkaart: ontwerp en details per onderdeel

Naslag bij CLAUDE.md: functienamen, opslagsleutels en waarom iets zo gebouwd is. Lees het kopje van het onderdeel waar je aan werkt; werk het bij als je dat onderdeel verandert.

## index.html bevat de pagina

index.html bevat de pagina (HTML, CSS en JS in één bestand). Geen build-stap, geen frameworks.

## perceel.js is een losse module zonder afhankelijkheden

perceel.js is een losse module zonder afhankelijkheden (PDOK, oppervlakte, zijden, water). Wordt hij in een andere app gekopieerd, verhoog dan het versienummer bovenin.

## Leaflet en de lettertypen staan in vendor/ en fonts/

Leaflet en de lettertypen staan in vendor/ en fonts/: niets van een CDN of Google laden.

## Taal in de app

Taal in de app: Nederlands, komma als decimaalteken.

## Gegevens staan in localStorage

Gegevens staan in localStorage (sleutels kaartTest*, perceelCache). Verander bestaande sleutels niet. Let op: deze app deelt de opslag met de Zaaihulp (zelfde github.io-domein).

## Grote gegevens staan in IndexedDB

Grote gegevens staan in IndexedDB (database "perceelkaart", store "kv", zelfde sleutelnamen als vroeger in localStorage): kaartNamen, kaartTestSelectie, kaartKavels, perceelCache, perceelCacheRef, kaartTekening (lijst GROOT in window.Opslag bovenin index.html). Opslag werkt als localStorage (getItem/setItem uit het geheugen, schrijven op de achtergrond); store.get/set gaan erdoorheen, en perceel.js krijgt hem via Perceel.zetOpslag. Lees en schrijf deze sleutels nooit rechtstreeks in localStorage. Overzetten: kopiëren, teruglezen, dan pas uit localStorage halen; merkteken kaartOpslag = "idb". Staat er later toch weer iets in localStorage (oude versie), dan wint de database en gaat het andere naar "reserve:<sleutel>:<tijd>". De app start pas als Opslag.klaar is (start()).

## Back-up

Back-up (Instellingen): bestand perceelkaart-backup-<datum>.json = {app: "perceelkaart", soort: "back-up", v: 1, gemaakt, sleutels: {sleutel: letterlijke opgeslagen tekst}} met alle kaart*-sleutels en de grote gegevens, zonder perceelcache, kaartOpslag, kaartGroepUitnodiging en kaartBackupTs (laatste back-up). Android: download, iPhone: delen (Bewaar in Bestanden). Terugzetten: eerst de huidige stand als reserve:voorTerugzetten:<tijd> in de database, dan vervangen, Opslag.bevries() en herstarten. Nieuwe kaart*-sleutels gaan vanzelf mee.

## Water op de kaart

Water op de kaart (oevers, strook, talud, strook tot insteek) alleen met Water tonen (waterZicht, niet onthouden), tijdens Oevers aanwijzen en direct na Water zoeken; de berekening (netto, bufferstrook) blijft altijd.

## Gevonden water vergeten

Gevonden water vergeten (vergeetWater: velden wauto, water, taludStatus, waterTs, reken, waterKort en de oevers uit wauto; zelf aangewezen oevers en extraWater blijven): automatisch bij het opstarten voor bedrijven die WATER_DAGEN (7) niet open waren (n.bekeken = laatst op de kaart gezet, alleen lokaal, ook bewaard bij de naam op de kaart via naarOpslag; of laatste waterTs), niet voor het bedrijf op de kaart; zonder n.bekeken eerst een week respijt. Knop Water vergeten (bWaterWeg) bij de percelen op de kaart.

## BGT via PDOK geeft ook geschiedenis

BGT via PDOK geeft ook geschiedenis (oude versies met eind_registratie, verdwenen objecten met termination_date): perceel.js (huidigBgt in haalBgt) houdt alleen huidige objecten. Water gezocht vanaf versie 128 heeft q.waterV = 2; ouder gezocht water krijgt in de lijst een melding om opnieuw te zoeken.

## Perceellabels op de kaart

Perceellabels op de kaart (tooltip .pnr, nummer + ha): pasLabels() na teken en zoomend; past het label niet in het perceel (schermgrootte), dan alleen het nummer (.pnrKlein) of niks (.pnrWeg); overlappen ze, dan wint het grootste perceel.

## Locatie

Locatie (Mijn locatie, GPS bij A/B): via pakLocatie(); zolang de toestemming niet "granted" is eerst de hint "kies Toestaan"; geweigerd of uit = #locHulp met stappen per telefoon/browser (locStappen: iPhone Safari/beginscherm, iPhone Chrome, Android, computer) en Opnieuw proberen. Een website kan de instellingen van de telefoon niet zelf openen; alleen op Android werkt de knop Open locatie-instellingen (#locHulpOpen, intent:#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end, getest door de gebruiker). Op iPhone getest: App-Prefs-links worden vanaf een website geweigerd ("De app kan niet worden geopend"), dus daar geen knop. iOS 26+: web-app op het beginscherm krijgt soms PERMISSION_DENIED terwijl Safari wel werkt (Apple-fout, developer.apple.com/forums/thread/804381); "Safari-websites" staat niet altijd in Locatievoorzieningen. Daarom: altijd echt getCurrentPosition proberen (Permissions API is daar onbetrouwbaar), en als laatste stap "Stel locatie en privacy opnieuw in". Wat bij een gebruiker wel werkte (iOS 26): de site in een gewoon Safari-tabblad met Instellingen → Apps → Safari → Locatie op Sta toe; dat staat als laatste stap in het kaartje voor de beginscherm-app.

## Andere grens per perceel

Andere grens per perceel (q.alt, wissel()): in de lijst alleen bij een referentieperceel de knop Wissel naar BRP-perceel (weg terug); een BRP-perceel heeft geen wissel-knop meer (gaf rommel; samen nemen = Percelen koppelen, alles omzetten = knop Grenzen, bBron), en voor BRP-percelen wordt het referentieperceel dan ook niet opgehaald.

## Bedrijf op de kaart

Bedrijf op de kaart (bekijken): tik = perceel erbij of eraf in de keuze (uitgelicht = Set van keys, volgorde in keuzeVolg); gekozen percelen oranje en bovenaan de lijst; #keuzeBox toont "Gekozen: n percelen, x ha bruto · netto y" met Keuze wissen. Inzoomen alleen bij kiezen uit de lijst.

## Knoppen bij het bedrijf op de kaart

Knoppen bij het bedrijf op de kaart: hoofdrij Klaar met <naam>, ⚙ (bBedrijfMenu), Percelen wijzigen, AB-lijnen exporteren, Route naar de boerderij en Boerderij doorsturen (WhatsApp) (#erfWa, erfWa(naam, e): wa.me met naam, adres en routelink; beide als er een boerderij is, ook met het paneel open; ook Doorsturen in het huisjes-popup); de rest (Naam wijzigen, Boerderij, Delen, Kaart offline bewaren, Bedrijf weghalen) in de rij onder ⚙ (bedrijfMenu, #bedrijfMenu, niet onthouden; ⚙ dicht = naam- en boerderijpaneel ook dicht). Per perceel hetzelfde: naast Route ernaartoe (routeKnop) staat Doorsturen (WhatsApp) (perceelWaKnop(q, titel): naam, perceel n, gewas, ha + routelink), in de percelenlijst en bij bemesten (kmStukKaart).

## Boerderij per bedrijf

Boerderij per bedrijf: n.erf = {lat, lon, adres} (erfSchoon), knop Boerderij (onder ⚙) bij het bedrijf op de kaart (zoeken via Locatieserver, Aantikken op de kaart = erfModus, Ik sta er nu = pakLocatie; adres via reverse), Route naar de boerderij (Google Maps). Huisjes voor alle bedrijven in erfLaag (tekenErven, popup met route en Percelen tonen); naam erbij vanaf zoom ERF_NAAM_ZOOM (16), daaronder alleen bij het bedrijf op de kaart (#map.erfVer), onder ERF_NAAM_ZOOM_ACTIEF (14) geen namen (#map.erfVerAlles). Huisjes (ook het gele) krimpen bij uitzoomen (ERF_SCHAAL per zoom, CSS-variabelen --erf-schaal en --erf-tekst op #map, transform op .erf); de naam zit via margin-top met --erf-schaal vlak boven het huisje (tooltip-offset 0). Gaat mee in de groep (onderdeel "erf" in naamItems/docUit/docItems/zetNaam) en in naarOpslag.

## Zoeken in de bedrijvenlijst

Zoeken in de bedrijvenlijst (#namenZoek, vanaf NAMEN_ZOEK_VANAF = 6 bedrijven): namenFilter() verbergt li's op li.dataset.zoek (naam, adres boerderij, middel; zoekVorm zonder hoofdletters/accenten), alle woorden moeten passen; Enter bij één treffer opent hem. Zoektekst niet bewaard.

## Zoeken op adres, postcode of plaats

Zoeken op adres, postcode of plaats (#zoekAdres naast Mijn locatie, lijst #zoekLijst eronder): PDOK Locatieserver suggest (api.pdok.nl/bzk/locatieserver/search/v3_1/suggest, types gemeente/woonplaats/weg/postcode/adres), kaart springt naar centroide_ll; werkt zonder locatie-toestemming.

## Groep

Groep (namen delen): groep/apps-script.gs in een eigen Google Sheet, web-app-URL in GROEP_URL_VAST in index.html (los van de Zaaihulp-groep). Opslag: kaartGroep (naam, code, apparaat), kaartGroepBasis (laatste gezamenlijke stand per naam, om samen te voegen), kaartGroepData. Bewaarde metingen gaan ook mee (soort "meting", id "meting:<id>", basis in kaartGroepBasis.m). Niet de sleutels groep*/groepUrl gebruiken: die zijn van de Zaaihulp. Uitnodiging: installeren.html?groep=<code> zet code en aan:true alvast in kaartGroep (naam blijft); de app opent bij code zonder naam meteen Instellingen met de cursor in het naamveld. Daarnaast zet installeren.html kaartGroepUitnodiging {code, ts} klaar; neemUitnodiging() pakt die op bij starten, visibilitychange en het storage-event (ook als de app al open stond of er al een naam is), haalt hem weg en opent Instellingen.

## Groepsbeheer

Groepsbeheer: het script houdt blad apparaten bij (apparaat, naam, toestel, status toegestaan/wacht/geblokkeerd, eerst/laatst gezien); de app stuurt apparaat, naam en toestel (toestelTxt) mee bij GET (query) en POST (body, wieIk()). Nieuwe telefoon = wacht: krijgt fout "wacht" (niks); scripteigenschap NIEUW = "kijken": wacht-telefoons mogen ophalen (alleenKijken in het antwoord) maar niet schrijven (fout "kijken"); geblokkeerd = fout "geblokkeerd". Eerste keer: blad apparaten gevuld met de apparaten uit blad data (toegestaan) en OVERGANG_TOT = 14 dagen waarin onbekende telefoons (en apps zonder apparaat-id) vanzelf toegestaan worden. Bij een nieuwe telefoon: bericht (BERICHTEN), lege Web Push (VAPID, zelfde code als het Werkplaatsbord) naar de abonnementen in blad beheer, en mail naar de eigenaar (MAIL = nee zet uit). Beheer met BEHEERCODE (≥ 6 tekens, niet gelijk aan de groepscode): POST {beheer, actie lijst/zet/weg/instelling/overgangStop/abonnement/afmelden/test}, GET ?beheer=&berichten=<sinds> voor de service worker. beheer.html (+ beheer.webmanifest, id /perceelkaart/beheer/, scope ./beheer; eigen icoon beheer-icon.svg → beheer-192/512.png en beheer-touch.png (180) voor iPhone, ook in de meldingen) = de beheerapp; code in localStorage pkBeheer (niet kaart*: dan ging hij mee in de back-up); sw.js toont de push (cache pk-beheer-push met url, beheer, laatst). In de app: groepAlleenKijken, en lukt versturen niet (of mag het nog niet) dan zet herstel() groepBasis terug voor wat niet verstuurd is (basisVoor), anders werd je wijziging de volgende keer teruggedraaid. Meer groepen: beheer.html beheert ook de groepen van Zaaihulp, Werkplaatsbord en Meetmaat (pkBeheer = {groepen: [{id, naam, url, code}], actief}; vroeger {code} = de Perceelkaart; BEKEND = hun script-URL's; tabblad per groep met wachtteller; ?app=<naam> opent die groep). Slot: na 10 verkeerde beheercodes binnen een uur is het beheer een uur dicht (beheerToegang_, BEHEER_FOUT/BEHEER_DICHT_TOT, fout "dicht" met tot, mail). De beheerapp staat in een eigen repo/adres (johndeere6110/groepsbeheer, https://johndeere6110.github.io/groepsbeheer/; BEHEER_URL in het script), omdat Android beheer.html binnen de scope van de Perceelkaart-app opende; perceelkaart/beheer.html stuurt alleen nog door (en meldt de oude push-inschrijving met scope ./beheer af en haalt die service worker weg). Wijzigingen aan de beheerapp: in die repo. Dit script is het meldpunt: POST {beheer, actie: "melding", app, titel, tekst, mail} → bericht (met app) + push (+ mail); de afspraak voor de andere apps staat in groep/BEHEER-AFSPRAAK.md. Getest met een Node-nabootsing van Apps Script (sheet, eigenschappen, mail, push; VAPID-handtekening echt gecontroleerd).

## Groep-veiligheid

Groep-veiligheid: groepSync doet niks als de database niet open is terwijl de gegevens daar staan (dbNietOpen: Opslag.modus niet idb en kaartOpslag = idb; anders lijkt 0 bedrijven = alles weggehaald, zo ging het in versie 153 mis). Verdwijnen er in één keer veel namen of metingen (VEEL_WEG: ≥ 4 en ≥ 25 % van de basis), hier of in de groep, dan wordt dat niet doorgegeven/overgenomen maar teruggezet (groepWaarschuwing in de status). Losse weghaalacties gaan gewoon door.

## Nieuw in de groep met eigen bedrijven

Nieuw in de groep met eigen bedrijven: bij de eerste echte sync met een groep die al bedrijven heeft (eersteKeer = groepBasis.bron anders; pas omgezet nadat de groep antwoordde, dus niet bij wacht/fout) krijgen eigen bedrijven met een naam die de groep niet kent n.lokaal = true (mee in naarOpslag). groepSync slaat lokaal over (tenzij de groep dezelfde naam heeft: dan gewoon samenvoegen). Bij Bedrijven het kaartje #nietGedeeld per bedrijf: Samenvoegen met X (lijktOp), Delen met de groep (delete n.lokaal) of Weghalen. Daarnaast #dubbelBox Mogelijk dubbel: paren met ≥ 80 % overlap van het kleinste (overlapMet: zelfde key of midden van het perceel in een perceel van de ander), samenvoegen in het bedrijf met de meeste percelen / boerderij / langste naam (voegBedrijfSamen(a, b): a's extra percelen, kunstmest/mest, wacht, erf, kavels naar b, a weg = ook weg in de groep), Andersom, Geen dubbel (kaartGeenDubbel, lijst paarId). Zitten alle percelen al in het andere bedrijf, dan heet de knop "<naam> weghalen (staat al in <ander>)" (zelfde actie), ook bij Niet gedeeld; Andersom heet "<groot> weghalen (n percelen gaan naar <klein>)" of, als ze gelijk zijn, ook "… (staat al in …)". Bewaar onder bedrijf met percelen die al grotendeels bij een bedrijf horen: eerst waarschuwing, armed Toch apart bewaren.

## Expert

Expert (Instellingen, knop bExpert, kaartExpert; alleen dit apparaat; zonder sleutel aan als kaartExpBochten aan stond of er lijnen in kaartTrekLijnen staan; var expert vroeg in de code): tabblad AB-lijnen (#tabTrek, .tabs.vijf maakt de letters smaller op smalle schermen), de knoppen AB-lijnen exporteren bij het bedrijf en in AB-lijn meten (trimbleBlok) en de bochten (expBochten = expert). Uit = alles daarvan weg, de lijnen blijven bewaard.

## AB-lijnen voor de trekker

AB-lijnen voor de trekker (paneelTrek, toonTab "trek", tabblad AB-lijnen met Expert aan; ook open via de knop AB-lijnen exporteren bij het bedrijf op de kaart of in AB-lijn meten; Terug-knop verborgen): lijst AB-lijnen in kaartTrekLijnen [{id, veld, naam, a, b}], klant/bedrijf/breedte in kaartTrimble. Klant = naamActief en bedrijf = plaats uit het boerderij-adres (plaatsVan; anders de bedrijfsnaam), tenzij zelf aangepast (klantZelf/bedrijfZelf + zelfVoor = naamActief bij het typen; vervalt bij een ander bedrijf op de kaart en bij Lijst wissen); zonder bedrijf op de kaart het bewaarde bedrijf waar de eerste lijn bij hoort (eigenaarBij(punten): punten van de lijn binnen een perceel of tot RAND_MARGE = 2 m van de grens, want Rand volgen/kanten liggen óp de rand; meeste punten wint), anders perceelkaart; veld = objBijPunt-naam (perceel N of kavelnaam) van het midden (zonder bedrijf op de kaart: perceel N/kavel van het bedrijf waar de lijn bij hoort, eigenaarBij in trekErbij, ook voor bochten en kanten); naam = eerste vrije "AB n" in dat veld. Erbij via: AB-kant van alle percelen (abKantVan: eigen obj.abLijn, anders Perceel.sporen(...).rand = de AB-rand, 15 m van de hoeken af), Kanten aantikken (trekModus "kant": zoals abTik de dichtstbijzijnde rand binnen 30 px, lijn = Perceel.sporen(geom, 3, {abPunt: tik}).rand; nog eens tikken = eruit), Zelf A en B tikken (trekModus "ab"; map-klik → trekTik), en de knop In de lijst voor de trekker in AB-lijn meten (trimbleBlok). Richting van de foto (trekModus "foto", fotoTik): tik op de luchtfoto; fotoRichting haalt de PDOK-luchtfoto (FOTO_URL, crossOrigin, ook uit de offline tegelcache) in een cirkel van FOTO_STRAAL = 80 m rond de tik (zoom 19, lager als het niet in 1024 px past), masker = die cirkel ∩ het perceel bij de tik, FOTO_INSET = 3 m van de rand af (anders telt de rand met de buren mee); grijs, 1-2-1 vervaagd, Scharr-gradiënt, structure tensor → koers haaks op de grootste helling (webmercator = hoekgetrouw op de bol, zelfde koers als Perceel.koers), zekerheid = (λ1−λ2)/(λ1+λ2). Daarna fijn afstellen (versie 208): de tensor zat op een echt perceel 0,3° naast de rijen (lijn liep bij inzoomen van de rijen af); projectie op een hoogdoorlaat (grijs − vervaag(…, 6)) zoekt ±3° in stappen van 0,25° en dan ±0,3° in stappen van 0,02° en ±0,02° in stappen van 0,001° de koers met het scherpste profiel dwars op de rijen; melding met 3 decimalen (echte nauwkeurigheid op PDOK-foto's eerder ±0,02–0,05°: vakken van 25 m langs één lijn gaven 176,03–176,10°). Onder FOTO_MIN = 0,12 geen lijn, onder FOTO_VAAG = 0,5 een waarschuwing. Getest op echte PDOK-foto's (versie 207): wintertarwe 88 % en 0,1° van de perceelrand, grasland zonder rijen 9 %; zonder perceelmasker wonnen sloten en wegen. Net naast een perceel (binnen 40 px van de rand, naastPerceel, versie 216): dat perceel nemen en de tik 2–10 m over de rand naar binnen zetten (anders wonnen kassen/erf, gemeld door andy 20-12). Buiten een perceel (goot of pad op het erf, versie 211/212): cirkel FOTO_LOS = 60 m zonder masker, lijn ±60 m door de tik, altijd een waarschuwing. Fijn (versie 214): de cirkel bij de tik op zoom 20 (9 cm, de echte resolutie van Actueel_orthoHR; zoom 21 is opgerekt) met FOTO_FIJN = 60 m; op het tarweperceel in Flevoland gaf zoom 20 (80 m) langs de hele lijn 176,084–176,087°, zoom 19 176,04–176,10°. fotoLengte: controle met cirkels op zoom 19 om de FOTO_STAP = 100 m (max 4 per kant), stukken > 1° tellen niet; melding "nagemeten op N andere plekken langs de lijn (L m): hoogstens X° verschil". Kaart: foto-laag maxNativeZoom 20 (offline bewaren blijft tot 19). (Een gedraaide strook langs de lijn met drawImage-transform geprobeerd: zat 0,13° naast op de testfoto, weggegooid.) Lijn = fotoLijn: door de tik met die koers tot de rand van het perceel, via trekErbij. Export trimbleZip(klant, bedrijf, velden): één zip, per veld een map AgGPS/Data/<klant>/<bedrijf>/<veld>/ met Swaths.shp/.shx/.dbf (swathsBestanden: dbf-kolommen zoals FmX 10.18, Operation 6, numRows 3), field.xml, origin.kml, <lon 5 dec>E<lat 5 dec>N.pos; maakZip zonder compressie. Getest op een FmX (Data Files → Copy, stuurde op de lijn). Lengte = Perceel.koers().afstand (klopt met Trimble's eigen Length). Lijnen met dezelfde veldnaam = één veldmap met meer lijnen; kopjes Veld/Lijnnaam (trekKop) en keuzelijst met de velden in de lijst (datalist trekVelden). Namen ASCII (trimbleTxt), dubbele lijnnamen per veld krijgen (2). Lengtes: TRIM_NAAM = 30 (klant/bedrijf/veld: kolombreedte 30 in EventHistory/Track3D van de FmX) en TRIM_LIJN = 25 (Swaths Name is 48, de FmX plakt bij verschuiven ', Verplaatst 12.345mR' erachter); invoervelden met maxlength, export kort in en meldt het. Werkbreedte optioneel (leeg = 3). Delen alleen als de telefoon bestanden kan delen, anders Downloaden. Op de USB-stick zetten (trekUsb, alleen als window.showDirectoryPicker bestaat = pc Chrome/Edge): stick (of AgGPS/Data erop) kiezen, trimbleBestanden rechtstreeks wegschrijven; bestaat een veld al dan eerst melden en armed (nog eens tikken = overschrijven, oude .pos in dat veld weg). Valtra (KML + .ini met onbekend Md5) nog niet. Bochten (alleen met Expert aan): Rand volgen (trekModus "bocht", bochtTik): beginpunt en eindpunt op de rand van hetzelfde perceel (randPunt binnen 30 px, randRing = buitenrand van het grootste deel), bocht = randPad langs de rand, de korte kant; Andere kant om (bochtAlt) wisselt. Begin en eind op twee verschillende percelen/kavels die tegen elkaar liggen: de rand van die twee samen (Perceel.samenvoegen met NAAD, posities via opRing), veld "perceel 1+2"; liggen ze los (sloot): melding. Tip in de melding: Percelen koppelen voor altijd één stuk. Lijn met pts (meer punten) in kaartTrekLijnen, export als polyline met die punten. Trimble markeert bochten niet apart (gewoon meer punten, één part); Length = afstand begin → eind, ook bij bochten (gecontroleerd op 33 bochten van een FmX-stick). Zelf tikken (trekTik) met keuze Recht (trekModus "ab") of Bocht ("vrijbocht", alleen met Expert aan; trekSoort onthoudt de keuze). Aanpassen met ✎ per lijn (trekEdit): versleepbare punten, rechte lijn A/B, zelf getikte bocht zijn knopen (l.knopen, pts = gladdeBocht(knopen)); trekPoly houdt de lijnen vast om live mee te slepen; een bocht zonder knopen (langs de rand, verschoven) wordt bij ✎ eerst omgezet (naarKnopen: Douglas-Peucker 0,4 → 0,05 m tot de gladde lijn < 0,5 m van de oude ligt; stukken die recht waren blijven recht). Bocht tikken (vbPunten): punten tikken, gladdeBocht(knopen, recht) = Hermite door de punten (raaklijn = midden tussen in- en uitgaande richting), recht[i] = stuk i→i+1 recht; naast een recht stuk krijgt de bocht de richting van dat stuk (geen knik); om de ~2 m een punt; knop Volgende stuk: recht/bocht (vbVolgRecht, vbRecht; l.recht bewaard bij de lijn); op elk stuk een knopje bocht/recht (stukKnoppen, op de lijn bij het midden van het stuk) om het achteraf te wisselen, ook bij ✎; Bocht klaar (≥ 3 punten), Laatste punt weg, Opnieuw; vbOpslaan() zet de getikte bocht ook in de lijst bij Klaar met tikken, een andere modus/knop en Terug (minder dan 3 punten: melding, niet opgeslagen); veld = perceel bij het middelste punt. Bocht-import op de FmX getest door de gebruiker (dec 2026): staat goed en de trekker volgt hem. Opzij (⇆ per lijn, trekOpzij, opzijRij): meters (trek.opzij, onthouden in kaartTrimble) en Naar binnen/Naar buiten (perceelKant: aan welke kant van de lijn het perceel ligt, punten 3 m links/rechts; onbekend = Links/Rechts gezien van A naar B); nieuwe lijn direct onder de oude in hetzelfde veld, naam "<naam> offset <m> m" (oude naam zo nodig ingekort tot TRIM_LIJN), l.offset = {van, m, kant} en in de lijst "offset 16,5 m naar binnen van <naam>" (lijnOpzij). In de app heet het Offset (knop ⇆). Recht: Perceel.verschuifLijn; bocht: bochtOpzij (om de 1 m, normaal over ±3 m, punten < d van de oude lijn en lussen eruit, glad, om de 2 m). Bij elke bocht in de lijst de krapste straal (krapsteStraal: glad, cirkel door ±10 m) en hoeveel gangen van de werkbreedte (breedteM, leeg = 3) naar de binnenkant goed gaan: straal blijft ≥ halve werkbreedte, n = floor((R − b/2) / b) (krapTxt). Machines voor de bochtcontrole (details #trekMachBox, machTeken; kaartMachines [{naam, breedte, rondes}], standaard trippel 9,5×3, Spuit 27×1, Maiszaaier 6×3, div 3 meter 3×5; var machines en function getal/nlGetal omdat trekPaneel eerder staat): krapTxt toont per machine ✓/✗ (rondes naar binnen, de lijn zelf = eerste ronde: past als R ≥ (rondes − 1)·b + b/2; max = floor((R − b/2)/b) + 1); geen machines = de tekst met het vakje Breedte. Waar het knelt (knelStukken/straalProfiel, grens knelGrens = strengste machine, zonder machines 1,5 × Breedte): rood onder de bocht op de kaart met label .knel "knelt · ± R m straal" (trekTeken), en in de lijst de knop Toon waar het knelt (zoomt erop, met tip ✎ of eerder laten eindigen). Knoppen per lijn (⇆ .oz, ✎ .pas, ×) staan naast de beschrijving onder de naamvakjes (.trekonder). Werkbreedte op de kaart (één vakje Werkbreedte #trek_breedte bovenin = trek.breedte, ook voor export en bochtcontrole; snelknoppen #trekBandKies = machines met een breedte (zet de breedte en de band aan) en Band op de kaart = trek.bandAan in kaartTrimble; bandKnoppen/zetBand; oude trek.band uit versie 201–203 wordt bij het laden omgezet): elke lijn krijgt een lichtblauwe band (dikke polyline, weight = breedte in pixels via bandPx, bij zoomend bijgewerkt; gaat live mee bij ✎-slepen via trekBand[id]) met donkere randen op ± b/2 (bandRand: verschuifLijn of bochtOpzij) en een label waar de rand het dichtst bij de kant komt (.bandt, rood .over als hij erover steekt); ook bij een bocht die je aan het tikken bent. Tijdens ✎ (trekEdit) of een bocht tikken (vbPunten ≥ 2) alleen de band van die lijn (bandAlleen), anders lopen de andere banden erdoorheen. kantAfstand: om de 2 m loodrecht op de lijn naar de dichtstbijzijnde grens van de percelen bij de lijn (lijnGeoms, ook voor perceelKant) binnen b/2 + 10 m, eerste/laatste 5 m niet (kopakker); gat = afstand − b/2 (lijn buiten het perceel: −(afstand + b/2)); in de lijst "werkbreedte 6 m: rand 1–1,5 m van de kant" of "steekt tot 4 m over de kant". Uitleg bij de knoppen (#trekUitleg) staat in een inklapbaar blok #trekUitlegBox, open/dicht onthouden in kaartTrekUitleg (standaard dicht). Uitkomsten in bandCache (sleutel = hash van de punten + breedte + bedrijf). Let op: een grens tussen twee eigen percelen telt ook als kant.

## AB-lijn meten

AB-lijn meten (vrijTik): met de muis linkerknop = A, rechterknop = B (map contextmenu; muisLaatst = laatste pointerdown was een muis); met de vinger zoals altijd (eerst A, dan B, daarna het dichtstbijzijnde; knopje A/B = dat punt). A/B-keuze (vrijKies) en A+ gaan voor. Vleugeltjes (versie 215): bij A en B (ook bij ✎ van een rechte AB-lijn) een streepje dwars op de lijn door het punt (CSS .abl.vrijp.vleugel::before, hoek --vh = koers, vleugel(m, k)), omdat het blokje het punt zelf afdekt; draait mee bij slepen.

## Tekening over de kaart

Tekening over de kaart (Instellingen → Experimenteel): .kaartlaag-bestand = JSON {app, soort "kaartlaag", v 1, naam, bron, grenzen [[zuid, west], [noord, oost]], png (base64, al rechtgezet in Web Mercator, wit doorzichtig)}; meer tegelijk: kaartTekening (IndexedDB) = lijst [{id, naam, bron, grenzen, png, aan}] (vroeger één object: tekLees maakt er een lijst van één van), laden mag met meer bestanden tegelijk (zelfde naam + grenzen = vervangen), per tekening Aan/Uit, Ernaartoe en Weghalen (#tekLijst), één zichtbaarheid-schuif voor allemaal in kaartTekeningStand.door; L.imageOverlay in pane "tekening" (z 350, tussen luchtfoto en percelen). Tekeningen van klanten nooit in de repo: alleen als bestand naar de gebruiker.

## Bemesten

Bemesten: kunstmest per perceel q.km {lha, noti, gedaan} en per naam n.km {wat, lha (standaard), noti}; mest hetzelfde in q.mest / n.mest (lha = m³/ha). De code in het tabblad werkt met q[KV] (KV = "km" of "mest"). Grenzen: kunstmest ≥ 50 l/ha (of 0); mest > 200 m³/ha alleen na "Ja, klopt". Instellingen: kaartBemSoort, kaartTankL, kaartTankM3, kaartKmZoom, kaartKmLabel. Combineren (knop kmCombiKnop): tikken zet stukken (ook van verschillende bedrijven) in kmCombi [{naam, key}], liters met de l/ha van elk bedrijf, samen tegen de tank (#kmCombi); niet bewaard. kmCombiAan/kmCombi zijn var en kmCombiStukken/kmCombiTeken functies, omdat kmKaartTeken (eerder in de code) ze gebruikt.

## Meten

Meten (tabblad, los van percelen): concept in kaartMetConcept (lijst stukken; vroeger één ring), bewaarde metingen in kaartMetingen ({id, naam, ts, vlakken (vroeger ring), m2, zaad}), laatste zaadinstelling in kaartMetZaad ({mengsel, manier nieuw|door, waarde, extra, zak}), mengsellijst met kg/ha per manier in kaartMetMengsels. Zakken (metKg): gewoon naar boven afgerond; marge alleen via Extra (%) (vroeger stiekem een zak erbij bij < 10 % over: weg op verzoek).

## Offline kaarttegels staan in de cache "tegels-perceelkaart"

Offline kaarttegels staan in de cache "tegels-perceelkaart" (Cache Storage); sw.js geeft ze. Die naam mag niet met "perceelkaart-" of "zaaihulp-" beginnen, want die caches ruimen de service workers bij een update op.

## Gebruik geen alert

Gebruik geen alert() of confirm(); gebruik armed() en een hint-tekst.

## Bij elke wijziging

Bij elke wijziging: verhoog het versienummer onderaan index.html ("versie 1" -> 2 enz., in de .voet) én in sw.js (perceelkaart-v1 -> v2), anders krijgen geïnstalleerde apps de update niet.

## Eigen app-identiteit

Eigen app-identiteit: manifest.webmanifest met "id": "/perceelkaart/". Niet veranderen, anders ziet de telefoon hem als een andere app. De Zaaihulp heeft "/zaaihulp/".

## brp2026/ bevat tegels met de concept-BRP van het lopende jaar voor …

brp2026/ bevat tegels met de concept-BRP van het lopende jaar voor één regio (index.json + i_j.json, compact formaat v2: zie tools/brp-regio.py en tegelUit in perceel.js), gemaakt met tools/brp-regio.py uit de PDOK-download. Houd de map klein: GitHub Pages brak bij 100 MB af op de 10-minutengrens. Verversen: script opnieuw draaien met hetzelfde RD-vak. Is het jaar definitief live in PDOK, dan kan de map weg (en de regel Perceel.gebruikRegio in index.html).

## Push direct naar main, zonder pull request

Push direct naar main, zonder pull request.

## app-android/

app-android/: Android-app (Capacitor) die de site laadt (server.url), gebouwd door .github/workflows/android.yml (android/ wordt in de workflow gemaakt, niet in de repo); APK op de release "android-test". Raakt de site zelf niet: voor wijzigingen hier geen versie ophogen.
