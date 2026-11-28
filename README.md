# Live-Spielfeld (Prototyp)

Eigenständige, übernehmbare Live-Ansicht eines Eishockeyspiels: Eisfläche, 5-gegen-5 plus Torhüter und Puck, durchgehend in Bewegung. Die Demo simuliert nur so viel wie nötig, um die Darstellung zu zeigen – keine Regeln, keine Spiel-Engine.

## Starten

```bash
npm install
npm run dev
# http://localhost:3000
```

Alternativ `npm run build` (Typecheck + Production-Build) und `npm run preview`.

## Bedienung

- **Pause / Weiter**, Geschwindigkeit **0,5× / 1× / 2×**, **Nächste Szene**
- Drei Szenen wechseln automatisch und abwechselnd für beide Teams:
  Zyklus & Blauer-Linien-Schuss, Breakout & 2-gegen-1, schnelles Passspiel & Direktabnahme.
- Schüsse, Saves, Abpraller und Tore werden pro Durchlauf leicht variiert.

## Übernahme in die Haupt-App

Die Ansicht ist eigenständig und enthält keine Spiellogik. Relevant sind ausschließlich:

| Datei | Zweck |
| --- | --- |
| `src/rink/RinkView.tsx` | React-Komponente (Canvas, Resize, Render-Loop) |
| `src/rink/types.ts` | **Datenvertrag**: `MatchFrame`, `SkaterFrame`, `PuckFrame`, `TeamAppearance`, `RinkEffect` |
| `src/rink/geometry.ts` | Spielfeldmaße, Tor-/Team-Hilfen, Koordinatengrenzen |
| `src/rink/render/*` | Eisfläche, Spieler-/Puck-Rendering, Effekte (intern) |
| `src/rink/index.ts` | Öffentliche Exporte |

Der Ordner `src/demo/**` (Choreografien, Simulation, HUD) ist reine Demo und muss **nicht** übernommen werden.

### Benutzung

```tsx
import { RinkView } from './rink';

<RinkView
  frame={frame}        // MatchFrame aus deiner Simulation
  teams={[home, away]} // TeamAppearance[]
  options={{ trails: true, numbers: true, effects: true }}
/>
```

Für hochfrequente Simulationen gibt es zusätzlich `frameRef` – damit lässt sich der Frame pro Animationsframe aktualisieren, ohne React-Renders auszulösen:

```tsx
<RinkView frameRef={frameRef} teams={teams} />
```

### Benötigte Daten pro Frame

Alle Angaben in **Metern**, Spielfeld 60 × 30 m, Ursprung in der Spielfeldmitte, Blick von oben. `x` läuft von −30 (linke Bande) bis +30, `y` von −15 bis +15. `facing` und `stridePhase` in Radiant, 0 = +x.

```ts
interface MatchFrame {
  time: number;                // Simulationszeit in s (Effekt-Alterung, Animation)
  skaters: SkaterFrame[];      // inkl. Torhüter (role: 'G')
  puck: PuckFrame;
  effects: RinkEffect[];       // optional, kurzlebige Pass-/Schuss-/Tor-Overlays
}

interface SkaterFrame {
  id: string;
  teamId: 'home' | 'away';
  number: number;
  role: 'F' | 'D' | 'G';
  handedness: 'left' | 'right';
  position: Vec2;              // Meter
  velocity: Vec2;              // m/s – für Blickrichtung/Animation
  facing: number;              // Radiant
  stridePhase: number;         // Animationsphase der Schritte
  effort: number;              // 0..1, Intensität (Tempo)
  hasPuck: boolean;            // Puckführer-Markierung
}

interface PuckFrame {
  position: Vec2;
  velocity: Vec2;
  height: number;              // Meter über dem Eis (Pässe/Schüsse)
  visible: boolean;
  ownerId: string | null;
}
```

`RinkEffect` (optional): `{ id, kind: 'pass' | 'shot' | 'goal' | 'save' | 'whistle', teamId?, from, to, born, duration }`. Die Ansicht blendet Effekte anhand von `frame.time` aus.

Teamfarben kommen aus `TeamAppearance` (`primary`, `secondary`, `accent`); die Eisfläche ist unabhängig von der Teamanzahl. Die Komponente füllt ihren Container vollständig aus – Höhe/Breite kommen von außen (z. B. `aspect-ratio: 1.815`).

## Design-Entscheidungen

- **Canvas statt DOM/SVG**: flüssige 60-fps-Darstellung mit vielen bewegten Objekten, Sub-Pixel-Positionen und weichen Effekten.
- **Trennung von Simulation und Darstellung**: `RinkView` zeichnet nur den übergebenen Frame. Wie die Bewegung entsteht, ist Sache der Haupt-App.
- **Bewegungsqualität in der Demo**: Beschleunigung, Bremsen und begrenzte Drehrate statt Interpolation zwischen Punkten; Torhüter folgen dem Puck, Spieler weichen einander aus; Pässe werden auf die vorausberechnete Position des Empfängers gespielt, Schüsse und Abpraller laufen über Puck-Physik.
- **Statische Eisfläche wird gecacht** (Offscreen-Canvas), pro Frame werden nur Spieler, Puck und Effekte gezeichnet.
