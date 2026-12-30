# Hydro

Webapp voor de iPhone die bijhoudt hoeveel je drinkt: dagdoel, eigen dranken en glazen,
een ring met je percentage en grafieken per dag en per maand.

- De app staat in `docs/` en heeft geen buildstap. GitHub Pages kan die map direct tonen.
- Alle gegevens staan in de opslag van de app op het toestel zelf. Alleen als je herinneringen
  aanzet, gaan de meldingstijden en het pushadres van het toestel naar de meldingsdienst in `server/`. Drankjes nooit.
- `docs/logic.js` bevat de rekenregels en het gegevensformaat, `docs/app.js` de schermen.
- `docs/sw.js` zorgt dat de app offline werkt. Verhoog `VERSION` daarin bij elke wijziging in `docs/`,
  anders krijgt een geïnstalleerde app de wijziging niet.

- `server/` is een kleine Cloudflare Worker die op de doorgegeven tijden een lege push stuurt.
  `docs/reminders.js` geeft de tijden door; het webadres van de Worker staat daar in `SERVER`. Leeg betekent: geen herinneringen in de app.

Lokaal draaien: `npm start`. Testen: `npm test`.
