# Design: CivicLens

The locked system. Every Hallmark run reads this first and all screens share it. Change it on purpose; the file is the rule.

## System

- Genre: editorial
- Shape: app screen (simulator, policy library, data explorer)
- Theme: Almanac's type, rules and surfaces, on CivicLens's own palette
- Axes: light/grotesk-sans/chromatic-cobalt, posture: committed (a navy header field)

## Tokens

`ui/tokens.css` is the source of truth for colour, type, space, radius and motion. No literal colour or font name goes in `ui/style.css` or a component; chart marks take their colour from classes (`.series-policy`, `.band-area`).

- **Navy** (`--color-field`) is the header band, with the Capitol engraved in white. **Gold** (`--color-signal`) appears only on it: the current page and the saved count.
- **Pale stock** (`--color-paper`) is the page. **The sheet** (`--color-sheet`, `.sheet`) is where the model prints: charts, tables, lists, dialogs. Controls sit on the stock.
- **Cobalt** (`--color-accent`) marks the primary action, sliders, the current selection, link underlines and the policy series. Nothing else.
- **Green and amber** (`--color-good`, `--color-caution`) mean toward and away from a metric's objective, as the methodology defines them, always beside an arrow.

## Type

- Hanken Grotesk: heads, controls, navigation.
- Newsreader: prose, table heads, captions, record names.
- IBM Plex Mono: figures only (`Figure` sets a unit in the text face), tabular, right-aligned in a column.
- Three weights: 400, 500, 600.

## Surfaces

- Two rules: a hairline parts rows, a 2px ink rule heads a sheet or a table. Square corners, 2px on controls. No shadows, no card inside a sheet.

## Controls

- Primary: cobalt fill, one per screen. Secondary: ink outline. Both 36px, 40px on a phone.
- Selected segment: navy fill. Selected tab or filter: a 3px cobalt rule.

## Motion

- Still. Colour changes on state at 120ms; nothing reveals or counts up.
