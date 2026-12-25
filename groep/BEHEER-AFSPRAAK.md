# Groepsbeheer: afspraak voor alle apps

Eén beheerapp (`https://johndeere6110.github.io/groepsbeheer/`, repo johndeere6110/groepsbeheer) beheert de groepen van alle apps:
Perceelkaart, Zaaihulp, Werkplaatsbord en Meetmaat. Elke app heeft een eigen groepsscript (Google Apps Script + Sheet).
De beheerapp praat met elk script via dezelfde **beheer-API**. Elk script stuurt zijn **eigen meldingen** (push en mail).
Er is geen gezamenlijk meldpunt meer: vroeger liepen de pushmeldingen van alle apps via het script van de Perceelkaart
(zie *Overstappen* onderaan deel 1).

Voorbeeld-implementatie: [`groep/apps-script.gs`](apps-script.gs) van de Perceelkaart (functies `appBlad_`, `toegang_`,
`meldNieuw_`, `beheer_`, `bericht_`, `berichtenSinds_`, `pushBeheer_`, `vapid_` en de rekenfuncties daaronder). Neem die logica over; pas alleen aan wat de app anders doet.

## 1. Het groepsscript van de app

### Blad `apparaten`
Precies deze kolommen (de beheerapp en de beheerder met de hand rekenen erop):

| apparaat | naam | toestel | status | eerst gezien | laatst gezien | opmerking |
|---|---|---|---|---|---|---|

- `status`: `toegestaan`, `wacht` of `geblokkeerd` (hoofdletters en spaties negeren: de beheerder typt het soms zelf).
- **Eerste keer** (blad bestaat nog niet): aanmaken en vullen met de apparaten/mensen die al meededen (status
  `toegestaan`, opmerking `was al lid`), en scripteigenschap `OVERGANG_TOT` = nu + 14 dagen (in ms).

### Blad `beheer`
De telefoons van de beheerder die een pushmelding van **deze** app willen, één rij per aanmelding:

| endpoint | p256dh | auth | sinds | laatste push |
|---|---|---|---|---|

### Toegang bij elke aanvraag van de app (met de GROEPSCODE)
De app stuurt bij **elke** GET (in de query) en POST (in de body) `apparaat`, `naam` en `toestel` mee.
Binnen het scriptslot (`LockService.getScriptLock()`):
1. Geen `apparaat` (oude app-versie): tijdens de overgang doorlaten, daarna `{ok: false, fout: "wacht"}`.
2. Onbekend apparaat: rij erbij met status `toegestaan` als het nog overgang is (opmerking `vanzelf toegestaan (overgang)`),
   anders `wacht`. Daarna **melden** (zie onder).
3. Bekend: `naam`/`toestel` bijwerken als ze veranderd zijn; `laatst gezien` hooguit elke 10 minuten bijwerken.
4. Antwoord:
   - `toegestaan` → gewoon verder;
   - `geblokkeerd` → `{ok: false, fout: "geblokkeerd"}` (ook niet lezen);
   - `wacht` en scripteigenschap `NIEUW` = `kijken` → lezen mag (zet `alleenKijken: true` in het antwoord),
     schrijven niet: `{ok: false, fout: "kijken"}`;
   - `wacht` (anders) → `{ok: false, fout: "wacht"}` en **geen gegevens**.
5. Stuur in het antwoord aan de app **nooit apparaat-id's** mee (ook niet per regel): met het id van een ander komt een
   geblokkeerde telefoon er weer in. Alleen de beheer-API geeft ze terug.

### Melden (nieuwe telefoon)
Tekst: `<naam> (<toestel>): wacht op jouw goedkeuring.`, of `…: mag alleen kijken tot jij hem toestaat.` (NIEUW = kijken),
of `…: vanzelf toegestaan (overgangstijd).`
Het eigen script doet twee dingen, **los van elkaar** (elk in een eigen try/catch: mislukt de een, dan gaat de ander
gewoon door, en een melding mag een aanvraag van de app nooit laten mislukken):
- **Push**: het bericht bewaren (titel `<Appnaam>: nieuwe telefoon`) en een push sturen naar alle telefoons in blad `beheer`.
- **Mail** naar `Session.getEffectiveUser().getEmail()`, als `MAIL` niet `nee` is. `MAIL` gaat alleen over de mail, niet over de push.

### Pushmeldingen (Web Push)
- **Eigen VAPID-sleutel** per script: maak hem bij het eerste gebruik en bewaar hem in de scripteigenschappen `VAPID_D`
  (geheim, nooit in een antwoord) en `VAPID_PUB`. Neem hem niet over van een andere app. Daarna niet meer veranderen:
  dan moet de beheerder de meldingen opnieuw aanzetten.
- **Berichten** in scripteigenschap `BERICHTEN`: `[{id, t, titel, tekst, app}]` (`t` in ms), de laatste 20 en hooguit 7 dagen oud.
- De push zelf is **leeg**, naar elk endpoint in blad `beheer`, ondertekend met de eigen sleutel (`pushBeheer_`).
  Gelukt → `laatste push` bijwerken; antwoord 404 of 410 → rij weghalen.
- De beheerapp haalt daarna de tekst op met **`GET ?beheer=<BEHEERCODE>&berichten=<sinds in ms>`** →
  `{ok: true, berichten: [...]}` met alles nieuwer dan `sinds`. Verkeerde code en slot: zelfde fouten als bij de beheer-API.
- In de beheerapp zet je de meldingen per tabblad (per app) aan. Zolang een script geen `vapid` teruggeeft, staat daar
  dat het script eerst bijgewerkt moet worden.

### Beheer-API (voor de beheerapp)
Scripteigenschap `BEHEERCODE` (minstens 6 tekens, **niet gelijk aan de groepscode**). In `doPost`: staat er `beheer`
in de body, dan is het de beheerapp:
- `beheer` fout → `{ok: false, fout: "beheercode"}`; geen BEHEERCODE ingesteld → `{ok: false, fout: "geenbeheercode"}`.
- `actie` (standaard `lijst`):
  - `zet` `{apparaat, status}` (alleen de drie statussen);
  - `weg` `{apparaat}` (rij weghalen; komt hij terug, dan is hij weer nieuw);
  - `instelling` `{nieuw: "wacht"|"kijken"}` en/of `{mail: "ja"|"nee"}` → scripteigenschappen `NIEUW` / `MAIL`;
  - `overgangStop` → `OVERGANG_TOT` = nu − 1;
  - `abonnement` `{abonnement: {endpoint, keys: {p256dh, auth}}, endpoint}` → rij in blad `beheer` (zelfde endpoint: de oude
    rij eerst weg); geen https-endpoint → `{ok: false, fout: "abonnement"}`;
  - `afmelden` `{endpoint}` → die rij uit blad `beheer`;
  - `test` → een testbericht bewaren en de push sturen (geen mail).
- **Slot**: na 10 verkeerde beheercodes binnen een uur is het beheer een uur dicht, ook met de goede code
  (`{ok: false, fout: "dicht", tot: <ms>}`), en krijgt de eigenaar een mail. Telling in scripteigenschap `BEHEER_FOUT`,
  dicht-tijd in `BEHEER_DICHT_TOT` (zie `beheerToegang_` in het Perceelkaart-script). De app zelf (groepscode) werkt gewoon door.
- Antwoord **altijd** (ook na zet/weg/…) de lijst:
  `{ok: true, apparaten: [{apparaat, naam, toestel, status, eerst, laatst, opmerking, namen}], nieuw: "wacht"|"kijken", mail: true|false, overgangTot, nu, vapid, aangemeld}`
  (`eerst`, `laatst`, `overgangTot`, `nu` in ms; `namen` = hoe vaak dit apparaat in de gegevens als laatste wijziger
  staat, mag 0 zijn; `vapid` = `VAPID_PUB`; `aangemeld` = staat het `endpoint` uit de aanvraag in blad `beheer`, zonder
  `endpoint` false).

### Handleiding (groep/HANDLEIDING.md van de app)
Eenmalig door de beheerder:
1. Nieuw script plakken en opslaan.
2. Scripteigenschap `BEHEERCODE` (eigen code voor deze groep).
3. Een functie `beheerInstellen()` uitvoeren (maakt de bladen apparaten en beheer en de VAPID-sleutel, en vraagt de
   toestemming voor externe verzoeken en mail).
4. Implementeren → Implementaties beheren → potloodje → Versie: **Nieuwe versie** (zelfde URL houden).
5. In de beheerapp: **+ Groep** → app kiezen (de URL staat er al) → beheercode van deze groep. Daarna in dat tabblad
   **Meldingen aan** en **Testmelding**.

### Overstappen van het oude meldpunt
- `MELD_URL` en `MELD_CODE` **vervallen**: haal de code die ze gebruikt uit het script. Pas als de nieuwe versie van het
  script geïmplementeerd is, de twee scripteigenschappen weghalen.
- Daarna in de beheerapp bij dat tabblad **Meldingen aan** zetten: een aanmelding bij de Perceelkaart telt niet voor de andere apps.
- Het Perceelkaart-script kent de actie `melding` voorlopig nog, alleen voor scripts die nog niet zijn bijgewerkt.
  Nieuwe scripts gebruiken hem niet. Zijn alle scripts om, dan mag hij weg.

## 2. De app zelf
- **Vaste apparaat-id** per installatie (bestaat er al een, gebruik die). Eigen opslagsleutel van de app (de apps
  delen localStorage op github.io).
- Bij elke aanvraag naar het groepsscript `apparaat`, `naam` (de naam die iemand in de groep invulde) en `toestel`
  meesturen. Toestel kort, bv. `Android 14 · SM-S911B`, `iPhone · iOS 18`, `Windows · pc` (model via
  `navigator.userAgentData.getHighEntropyValues(["model"])` waar het kan; zie `toestelTxt` in de index.html van de Perceelkaart).
- Fouten `wacht`, `kijken`, `geblokkeerd` netjes tonen in de groepsstatus:
  - wacht: "Wacht op goedkeuring van de beheerder: die heeft een melding gekregen. …";
  - kijken: "Je mag nog alleen kijken: wat je hier verandert gaat pas naar de groep als de beheerder je toestaat.";
  - geblokkeerd: "Deze telefoon mag niet (meer) meedoen met de groep. Vraag het de beheerder."
- **Nooit** een fout behandelen als een lege groep: lokaal niks weghalen of overschrijven. Gewoon bij de volgende ronde opnieuw.
- `alleenKijken` in het antwoord: wel ophalen en tonen, **niks versturen**, en eigen wijzigingen bewaren zodat ze
  meegaan zodra de telefoon is toegestaan.
- Houdt de app een "laatste gezamenlijke stand" bij om samen te voegen: werk die pas bij **nadat** het versturen gelukt is
  (of zet hem terug als het mislukt). Anders denkt de app de volgende keer dat de wijziging al in de groep staat en
  draait hij hem terug.

## 3. Testen
Geen echte Google nodig: draai `apps-script.gs` in Node met nagebootste diensten (SpreadsheetApp, PropertiesService,
LockService, ContentService, MailApp, UrlFetchApp) en laat de app er in Playwright tegen praten. Test minstens:
overgang (bestaande leden blijven werken), nieuwe telefoon wacht en krijgt niks, alleen kijken (wijziging blijft lokaal,
gaat mee na toestaan), blokkeren, beheer-API (lijst/zet/weg/instelling/overgangStop, verkeerde code), meldingen (abonnement/afmelden/test,
`vapid` en `aangemeld` in de lijst, berichten ophalen; nieuwe telefoon geeft push én mail, en de een gaat door als de ander mislukt).
