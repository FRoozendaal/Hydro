# Hydro

Webapp voor de iPhone die bijhoudt hoeveel je drinkt: dagdoel, eigen dranken en glazen,
een ring met je percentage en grafieken per dag en per maand.

- De app staat in `docs/` en heeft geen buildstap. GitHub Pages kan die map direct tonen.
- Alle gegevens staan in de opslag van de app op het toestel zelf. Er gaat niets naar een server.
- `docs/logic.js` bevat de rekenregels en het gegevensformaat, `docs/app.js` de schermen.
- `docs/sw.js` zorgt dat de app offline werkt. Verhoog `VERSION` daarin bij elke wijziging in `docs/`,
  anders krijgt een geïnstalleerde app de wijziging niet.

Lokaal draaien: `npm start`. Testen: `npm test`.
