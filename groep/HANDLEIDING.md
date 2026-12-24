# Groep instellen (Google Sheet)

De Perceelkaart kan namen (een boer met zijn percelen) delen met een groep: welke percelen, de grens, kavels, AB-keuzes,
zelf aangewezen oevers en de kunstmest (l/ha, notities, gedaan). Iedereen in de groep kan een naam aanpassen; de app
voegt het per perceel samen. Alles komt in één Google Sheet; de app stuurt en haalt op via een klein script in die sheet.
Eenmalig instellen, daarna gaat het vanzelf. Dit is een aparte groep, los van die van de Zaaihulp.

Ook bewaarde metingen uit het tabblad **Meten** (tuinen, weides: stukken, mengsel, kg/ha) gaan mee, als regel met soort `meting`.

Wat niet gedeeld wordt: de vorm van de percelen (haalt elke telefoon zelf op), gevonden water (Water zoeken doet elke
telefoon zelf), offline kaarten en de instellingen (spuitbreedte, tank enz.).

## 1. Sheet maken
1. Log in bij Google, het liefst met een apart account voor de groep (bv. hetzelfde account als voor de Zaaihulp-groep).
2. Ga naar [sheets.new](https://sheets.new). Geef de sheet een naam, bv. **Perceelkaart groep**.

## 2. Script erin zetten
1. In de sheet: **Uitbreidingen → Apps Script** (in sommige versies heet het menu **Extensies**).
2. Haal de voorbeeldtekst weg en plak de inhoud van [`apps-script.gs`](apps-script.gs). Klik op opslaan (schijfje).
3. Links: **Projectinstellingen** (tandwiel) → onderaan **Scripteigenschappen** → **Scripteigenschap toevoegen**:
   - Eigenschap: `GROEPSCODE`
   - Waarde: een code die je zelf verzint, bv. `percelen-noordholland-26`. Niet te kort: wie de code kent, kan schrijven.
     Liefst een andere code dan die van de Zaaihulp-groep.

## 3. Publiceren als web-app
1. Rechtsboven **Implementeren → Nieuwe implementatie**.
2. Type (tandwiel): **Web-app**.
3. Uitvoeren als: **Ik**. Wie heeft toegang: **Iedereen**.
4. **Implementeren**. Google vraagt toestemming: kies je account → *Geavanceerd* → *Ga naar … (onveilig)* → *Toestaan*.
   (Google waarschuwt omdat het een eigen script is; het script kan alleen bij deze ene sheet.)
5. Kopieer de **URL van de web-app** (eindigt op `/exec`) en stuur die naar de ontwikkelaar van de app. Die zet hem
   vast in de app; daarna hoeft niemand meer iets met die URL te doen.

## 4. Meedoen
- In de app, tandwiel rechtsboven → **Groep** → *Meedoen met de groep*, je naam en de groepscode invullen.
- Of: één persoon tikt op **Stuur groepslink** en stuurt die naar de rest. Wie de link opent, doet meteen mee
  (alleen zijn naam nog invullen).
- Heeft iemand de app nog niet: tik (terwijl je in de groep zit) op **Installatielink met groep**. Die link installeert
  de app én zet de groep alvast klaar; bij de eerste keer openen vraagt de app alleen de naam. Op een iPhone ziet
  de app op het beginscherm de uitnodiging soms niet; daarom staat de groepscode op de installatiepagina, om in de
  app zelf in te vullen.
- Alle namen op je telefoon gaan naar de groep, en die van de anderen komen erbij. Een naam die al bestond
  (zelfde naam) wordt samengevoegd.

## Hoe het samenvoegen werkt
- Per naam en per perceel: wat alleen jij veranderde gaat naar de groep, wat alleen een ander veranderde komt bij jou.
- Veranderden twee mensen hetzelfde (bv. allebei de l/ha van hetzelfde perceel), dan wint wie het laatst bijwerkt.
- Haalt iemand een naam weg, dan verdwijnt hij bij iedereen. Paste iemand anders hem intussen aan, dan komt hij terug.
- De app werkt vanzelf bij als je hem opent of terughaalt van de achtergrond, elke 5 minuten zolang hij openstaat, en
  een paar seconden na een wijziging. Meteen: **Nu bijwerken**.

## Beheer
- Alles staat in het blad **data**, één regel per naam. Kolom *omschrijving* is leesbaar, kolom *data* is voor de app,
  kolom *van* is wie hem het laatst aanpaste.
- Het blad **namen** is een overzicht om te lezen (wordt na elke keer bijwerken opnieuw gemaakt). Meteen zien: in de
  Apps Script-editor de functie `overzichtNu` kiezen en *Uitvoeren*.
- **Een naam bij iedereen weghalen:** zet in kolom **weg** bijvoorbeeld `ja`. Bij het volgende bijwerken is hij bij
  iedereen weg, ook als een telefoon hem later opnieuw stuurt. Terugzetten: kolom *weg* weer leegmaken.
- **Definitief opruimen:** een regel met `verwijderd` mag je helemaal weghalen (rechtsklik op het rijnummer → *Rij
  verwijderen*).
- **Script aangepast?** Implementeren → *Implementaties beheren* → potloodje → Versie: *Nieuwe versie* → Implementeren.
  Zo blijft de URL hetzelfde.
- **Code veranderen:** pas `GROEPSCODE` aan bij de scripteigenschappen. Iedereen moet dan de nieuwe code invullen
  (of een nieuwe groepslink krijgen).

## Groepsbeheer: wie doet er mee (toestaan, alleen kijken, blokkeren)
Elke telefoon (eigenlijk elke installatie van de app) heeft een eigen nummer. Het script houdt in het blad **apparaten**
bij wie er met de groep praat, met een status:
- **toegestaan**: doet gewoon mee;
- **wacht**: nieuwe telefoon, nog niet door jou toegestaan. Krijgt niks en kan niks (of: alleen kijken, zie hieronder);
- **geblokkeerd**: krijgt niks meer en kan niks meer.

Wie de app wist en opnieuw installeert, krijgt een nieuw nummer en komt dus weer op **wacht**. Daarom werkt het
pas echt met goedkeuren: alleen de groepscode is dan niet meer genoeg om bij de klantgegevens te komen.

### Eenmalig instellen (bestaande groep)
1. Open de sheet → **Uitbreidingen → Apps Script**. Vervang alles door de nieuwe [`apps-script.gs`](apps-script.gs) en sla op.
2. **Projectinstellingen** (tandwiel) → **Scripteigenschappen** → **Scripteigenschap toevoegen**:
   - Eigenschap: `BEHEERCODE`
   - Waarde: een code die alleen jij weet, minstens 6 tekens en **anders dan de groepscode**. Geef hem aan niemand.
3. Terug naar de editor, kies bovenin de functie **beheerInstellen** en klik **Uitvoeren**. Google vraagt opnieuw
   toestemming (nu ook voor mail versturen en voor externe verzoeken, nodig voor de pushmelding): kies je account →
   *Geavanceerd* → *Ga naar … (onveilig)* → *Toestaan*. Er komt een blad **apparaten** bij met iedereen die al meedeed.
4. **Implementeren → Implementaties beheren** → potloodje bij de bestaande implementatie → bij *Versie* **Nieuwe versie**
   → **Implementeren**. Zo blijft de URL hetzelfde en hoeft niemand iets te doen. (Niet *Nieuwe implementatie*: dan
   krijg je een nieuwe URL.)

### De beheerapp
- Open op je eigen telefoon **https://johndeere6110.github.io/groepsbeheer/**, vul de beheercode in en zet
  hem op je beginscherm (Android: ⋮ → *Toevoegen aan startscherm*; iPhone: Deel → *Zet op beginscherm*). Het is een
  eigen appje (**Groepsbeheer**, repo johndeere6110/groepsbeheer), los van de Perceelkaart.
- **Meldingen aan**: je krijgt een melding als er een nieuwe telefoon bij komt. Dit zet je per app (tabblad) aan. Op een iPhone kan dat alleen vanuit
  het appje op het beginscherm. Daarnaast krijg je een mail (uit te zetten in de beheerapp).
- Bovenaan staat wie er **wacht**, met **Toestaan** en **Blokkeren**. Daaronder iedereen die toegestaan of geblokkeerd is.
- **Nieuwe telefoons: Niks / Alleen kijken.** Standaard *Niks*. Weet je dat je even geen tijd hebt, zet hem dan op
  *Alleen kijken*: nieuwe telefoons zien de bedrijven dan al, maar wat ze veranderen blijft op hun telefoon tot jij ze
  toestaat (dan gaat het alsnog mee).

### Groepen van de andere apps (Zaaihulp, Werkplaatsbord, Meetmaat)
De beheerapp kan ook de groepen van je andere apps beheren: **+ Groep** → app kiezen (de URL staat er al) → de
beheercode van die groep. Elke groep krijgt een eigen tabblad met een teller voor wie er wacht. Elke app
stuurt zijn eigen meldingen (push en mail) vanuit zijn eigen script. Zet ze dus in elk tabblad apart aan met **Meldingen aan**
en probeer het met **Testmelding**. Staat daar dat het groepsscript nog geen meldingen kan sturen, werk dan eerst het
script van die app bij (handleiding in de repo van die app). `MELD_URL` en `MELD_CODE` zijn daarna niet meer nodig: die
mag je bij de scripteigenschappen van die app weghalen. Hoe de scripts werken staat in [`BEHEER-AFSPRAAK.md`](BEHEER-AFSPRAAK.md).

### Slot
Na 10 verkeerde beheercodes binnen een uur is het beheer een uur dicht (ook met de goede code) en krijg je een mail.
Was jij dat niet, verander dan de `BEHEERCODE` in de scripteigenschappen (en vul de nieuwe in de beheerapp in).

### Overgangstijd
Na het overstappen komen de eerste 14 dagen ook onbekende telefoons vanzelf op **toegestaan**: zo wordt niemand die
al meedeed (maar nog niks had veranderd) ineens buitengesloten. Je krijgt wel per telefoon een melding. Doet iedereen
weer mee, tik dan in de beheerapp op **Overgang nu stoppen**.

### Met de hand
In het blad **apparaten** kun je de kolom *status* ook zelf veranderen (toegestaan, wacht of geblokkeerd). Een rij
weghalen mag: komt die telefoon terug, dan staat hij weer bij de nieuwe telefoons.
