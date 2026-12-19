# LayaAir Unity-Style Anchor Presets

[English](README.md) | [简体中文](README_CN.md)

A lightweight **LayaAir 3.x IDE editor extension** that brings **Unity RectTransform-style Anchor Presets** and synchronized Rect fields (`Pos X / Pos Y / Width / Height` and `Left / Top / Right / Bottom`) directly into LayaAir's Inspector for `GWidget` UI nodes.

![Anchor Presets Inspector Preview](docs/images/inspector-preview.png)

## Features

- **Unity-Style 4×4 Anchor Grid**: Quickly configure `left / center / right / stretch` × `top / middle / bottom / stretch` presets directly from `Basics -> Position` in the LayaAir Inspector.
- **Native `Relation` Sync**: Writes standard LayaAir `ui2` `Relation` rules (`Left_Left`, `Center_Center`, `Right_Right`, `Width`, `Top_Top`, `Middle_Middle`, `Bottom_Bottom`, `Height`) relative to the parent node.
- **Dynamic 4-Parameter Rect Fields**:
  - Non-stretch axes display **`Pos X` / `Width`** or **`Pos Y` / `Height`** relative to the active anchor point (using Unity's Y-up `Pos Y` display convention).
  - Stretch axes automatically switch to **`Left` / `Right`** or **`Top` / `Bottom`** margin inputs.
  - Modifying margins or positions keeps LayaAir's native `x`, `y`, `width`, and `height` synchronized without losing stretch behavior.
- **One-Click Modifiers (`Shift` / `Alt`)**:
  - **Set Anchor (`Shift`)**: Also updates `anchorX` and `anchorY` to match the selected preset.
  - **Snap Position / Stretch (`Alt`)**: Also snaps edges/center or stretches the widget to fit its parent bounds.
- **Zero Runtime Overhead**: Pure IDE editor scripts (`@IEditor.onLoad`, `@IEditor.inspectorField`); nothing is added to your game runtime bundle.

## Requirements

- **LayaAir IDE 3.3 / 3.4+** (tested on **LayaAir 3.4.4**)
- Project UI system set to **`ui2`** (`GWidget` / `GImage` / `GButton` / `GTextField` / `GPanel` using `Relation`)
- Not compatible with LayaAir 2.x or legacy `Widget` / `Box` UI nodes without `GWidget`.

## Installation

1. Copy the two TypeScript files from [`src/editor/`](src/editor/) into your LayaAir project's `src/editor/` folder (do not copy `.meta` files — let your LayaAir IDE generate fresh UUIDs):
   - `src/editor/AnchorPresetsField.ts`
   - `src/editor/AnchorPresetsInspector.ts`
2. Return to LayaAir IDE and wait for scripts to compile (if the panel does not appear immediately, reload editor extensions or restart the IDE once).
3. Select any `GWidget`-based UI node that has a parent node in a scene or prefab. **Anchor Presets** will appear right below **Position** in the Inspector.

## Usage Tips

- **Expand / Collapse Grid**: Click the preset icon button or the label (e.g. `stretch/top ▼`) to toggle the 4×4 preset matrix.
- **Margin Stretching**: Select `stretch` horizontally (or vertically), then type margin values into `Left` / `Right` (or `Top` / `Bottom`) — the node stays stretched to its parent with your exact insets while LayaAir's native `Position` and `Size` stay synced automatically.
- **Multi-Select Support**: Selecting multiple UI nodes applies preset changes across all selected nodes with a parent.

## Repository Structure

```text
laya-unity-anchor-presets/
├── docs/
│   └── images/
│       └── inspector-preview.png
├── src/
│   └── editor/
│       ├── AnchorPresetsField.ts
│       └── AnchorPresetsInspector.ts
├── LICENSE
├── README.md
└── README_CN.md
```

## License

[MIT](LICENSE)
