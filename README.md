# Cozy Paradise – Möbel-Layout

Kleiner Web-Editor, um Möbel in einem Raum zu verschieben und Layouts zu vergleichen.
2D-Grundriss (oben) zum Bearbeiten, 3D-Ansicht mit festen Kameraperspektiven.

**Live:** https://clemensoso.github.io/cozy-paradise/

## Bedienung

- Möbel im Grundriss ziehen
- `R` oder Doppelklick: 90° drehen (`Shift` = andersherum)
- Pfeiltasten: im Raster schieben (`Shift` = 10 Schritte)
- Schalter oben: Raster, Kollision mit Wänden, mit anderen Möbeln, Türbereich freihalten, Abstände
- Export / Import speichert das Layout als JSON-Datei; der aktuelle Stand bleibt außerdem im Browser erhalten

## Daten anpassen

- Grundriss, Fenster, Tür, Heizungen: [`src/data/room.ts`](src/data/room.ts)
- Möbel und Startlayout: [`src/data/furniture.ts`](src/data/furniture.ts)

Alle Maße in cm. Koordinaten: Ursprung oben links (Innenecke), x nach rechts, y nach unten.

## Entwicklung

```bash
npm install
npm run dev
```

`npm run build` erzeugt `dist/`. Bei jedem Push auf `main` baut eine GitHub Action die Seite und veröffentlicht sie auf GitHub Pages.
