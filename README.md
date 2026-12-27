# CaloriFit

Kalorienzähler als Webseite: Kalorienbedarf, Tagebuch, Barcode-Scanner, eigene Lebensmittel und Gewichtsverlauf.

Die App hat keinen Server. Alle Eingaben bleiben im Browser des jeweiligen Geräts, im Repository liegen keine persönlichen Daten.

- `index.html`, `app.js`: die App
- `lebensmittel.js`: Grundnahrungsmittel mit Durchschnittswerten
- `produkte.csv`: Produkte aus [Open Food Facts](https://world.openfoodfacts.org), Lizenz [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)
- `zxing.min.js`: Barcode-Leser [@zxing/library](https://github.com/zxing-js/library) 0.21.3
- `lexend.woff2`: Schrift [Lexend](https://www.lexend.com), Lizenz OFL

Veröffentlichen: Settings → Pages → Deploy from a branch → `main`, Ordner `/ (root)`.
