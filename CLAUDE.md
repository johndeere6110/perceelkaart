# Perceelkaart
Web-app (PWA) om percelen te kiezen op de kaart (PDOK BRP), hectares, bufferstroken langs water, bemesten, meten, AB-lijnen voor de trekker en een groep om bedrijven te delen. Los van de Zaaihulp.

**Details per onderdeel (functienamen, sleutels, ontwerpkeuzes): docs/ONTWERP.md.** Lees daar het kopje van het onderdeel waar je aan werkt, niet het hele bestand. Verander je een onderdeel, werk dat kopje bij (kort houden).

## Vaste regels
- index.html = de hele pagina (HTML, CSS, JS). Geen build-stap, geen frameworks. perceel.js = losse module zonder afhankelijkheden (gekopieerd naar een andere app: versie bovenin ophogen).
- Niets van een CDN of Google: Leaflet in vendor/, lettertypen in fonts/.
- Taal in de app: Nederlands, komma als decimaalteken.
- Geen alert() of confirm(): armed() (twee keer tikken) en een hint-tekst.
- Bij elke wijziging aan de site: "versie N" onderaan index.html (.voet) én perceelkaart-vN in sw.js ophogen, anders krijgen geïnstalleerde apps de update niet. Alleen docs of app-android/: niet ophogen.
- manifest.webmanifest "id": "/perceelkaart/" nooit veranderen.
- Push naar main zonder pull request, nadat andy de testversie heeft geprobeerd en goed vond (zie Testversie). Alleen docs of app-android/: direct naar main.

## Testversie (eerst proberen, dan pushen)
- Testsite: Cloudflare Pages-project gekoppeld aan deze repo, productiebranch `test`, zonder build. Een push naar branch `test` staat binnen ± 1 minuut op de test-link (https://perceelkaart-test.pages.dev/, Cloudflare-project perceelkaart-test op andy's account; preview-deploys van andere branches staan uit). Geen tests ertussen.
- Werkwijze: tests van het onderdeel draaien, de versie naar branch `test` pushen, andy de link geven ("TESTVERSIE" staat bovenin, versie N onderin). Na zijn akkoord naar main (dan draaien de tests en komt hij op GitHub Pages). Meerdere wijzigingen mogen eerst samen op `test` (elk met een eigen versienummer of één voor allemaal) en gaan dan in één keer naar main als andy dat zegt.
- Delen met andere threads: `test` nooit force-pushen. Staat er werk van een andere thread op dat nog niet op main staat, eerst `git fetch origin test` en jouw commits daarop zetten (merge), en andy zeggen wat er allemaal op de testsite staat. Naar main gaan alleen de commits die andy goedkeurde (niet zomaar de stand van `test`).
- Eigen adres = eigen opslag (localStorage, IndexedDB, service worker): de echte app en de Zaaihulp merken er niets van. Wel leeg: percelen opnieuw kiezen of een back-up terugzetten. Op *.pages.dev praat de app nooit met het groepsscript (TESTSITE: groepUrl() is leeg), zodat er niks naar andere mensen gaat; de groep test je met de tests (groep-harness.js).
- https, dus GPS, installeren als app en de service worker werken; PDOK ook (CORS staat open).

## Opslag (gebruikers mogen niks kwijtraken)
- Bestaande sleutels nooit hernoemen. De opslag wordt gedeeld met de Zaaihulp (zelfde github.io-domein): sleutels groep*/groepUrl zijn van de Zaaihulp.
- Grote gegevens (kaartNamen, kaartTestSelectie, kaartKavels, perceelCache, perceelCacheRef, kaartTekening, kaartValtraGrens) staan in IndexedDB via window.Opslag: lees en schrijf die nooit rechtstreeks in localStorage. De app start pas als Opslag.klaar is.
- Nieuwe kaart*-sleutels gaan vanzelf mee in de back-up; een nieuwe grote sleutel (IndexedDB) niet: die zelf in backupSleutels() zetten.
- Offline tegels: cache "tegels-perceelkaart" (mag niet met "perceelkaart-" of "zaaihulp-" beginnen).

## Groep en veiligheid
- groepSync nooit laten werken als de database niet open is (dbNietOpen), en veel tegelijk verdwenen (VEEL_WEG) niet doorgeven: zo ging het in versie 153 mis.
- Geen groepscodes, beheercodes of andere geheimen in de repo of de app; ze staan alleen in de scripteigenschappen en op de telefoon.
- Tekeningen en gegevens van klanten nooit in de repo.
- Groepsscript: groep/apps-script.gs (ook het meldpunt voor de andere apps; afspraak in groep/BEHEER-AFSPRAAK.md). De beheerapp staat in de repo johndeere6110/groepsbeheer.

## Overig
- brp2026/: concept-BRP-tegels voor één regio (tools/brp-regio.py). Klein houden (GitHub Pages brak bij 100 MB).
- app-android/: Capacitor-app die de site laadt, gebouwd door .github/workflows/android.yml; APK op release "android-test".
- Testen: tests/ (tests/alles.sh, uitleg in tests/README.md): Playwright met de pagina via een route (https://app/…), het groepsscript nagebootst in Node. Alleen verzonnen gegevens. Iets nieuws = een test erbij. Op GitHub: .github/workflows/pages.yml draait de tests en publiceert de site pas als ze goed zijn (rood = site niet bijgewerkt).
