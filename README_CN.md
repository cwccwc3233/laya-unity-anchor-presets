# LayaAir Unity 风格 Anchor Presets 插件

[English](README.md) | [简体中文](README_CN.md)

一个轻量的 **LayaAir 3.x IDE 编辑器扩展工具**，在属性面板（Inspector）的 `Basics -> Position` 下方注入 **Unity RectTransform 风格的 Anchor Presets** 九宫格预设与四项边距/坐标联动输入框，并自动同步 LayaAir 原生的位置、尺寸与 `Relation` 约束。

![Anchor Presets 属性面板预览](docs/images/inspector-preview.png)

![Anchor Presets 4x4 九宫格展开预览](docs/images/anchor-presets-grid-en.png)

## 核心特性

- **Unity 风格 4×4 九宫格预设**：支持 `left / center / right / stretch` × `top / middle / bottom / stretch` 快速对齐与拉伸切换。
- **自动写入原生 `Relation`**：自动生成或更新相对于父节点的 LayaAir `ui2` `Relation`（`Left_Left`、`Center_Center`、`Right_Right`、`Width`、`Top_Top`、`Middle_Middle`、`Bottom_Bottom`、`Height`）。
- **四项 Rect 参数实时联动**：
  - 非拉伸轴显示相对于当前锚点基准的 **`Pos X` / `Width`** 或 **`Pos Y` / `Height`**（`Pos Y` 沿用 Unity 向上为正的直觉习惯）。
  - 开启拉伸（`stretch`）后自动切换为 **`Left` / `Right`** 或 **`Top` / `Bottom`** 四周留白边距输入。
  - 调整任意参数时，自动换算并同步写入 LayaAir 原生的 `x`、`y`、`width`、`height`，同时保持拉伸状态不丢失。
- **常用修饰键联动（`Shift` / `Alt`）**：
  - **Also set Anchor (`Shift`)**：将节点自身的 `anchorX` / `anchorY` 同步对齐到所选锚点方位。
  - **Also set Position (`Alt`)**：自动将节点边缘/中心贴齐父节点，或在拉伸模式下按父节点尺寸铺满。
- **零运行时侵入**：纯编辑器扩展脚本（`@IEditor.onLoad`、`@IEditor.inspectorField`），不涉及任何游戏运行期代码与包体体积。

## 版本与环境要求

- **LayaAir IDE 3.3 / 3.4+**（已在 **LayaAir 3.4.4** 实际验证）
- 工程 UI 模块启用了新版 **`ui2`**（即基于 `GWidget` / `GImage` / `GButton` / `GTextField` / `GPanel` 与 `Relation` 的 UI 体系）
- **暂不支持** LayaAir 2.x 或未启用 `GWidget` 的老式 `Widget` / `Box` UI 节点。

## 安装方法

1. 将本仓库 [`src/editor/`](src/editor/) 下的两个 TypeScript 文件复制到你的 LayaAir 项目 `src/editor/` 目录中（无需复制 `.meta` 文件，让目标工程 IDE 自动生成新的 UUID）：
   - `src/editor/AnchorPresetsField.ts`
   - `src/editor/AnchorPresetsInspector.ts`
2. 切回 LayaAir IDE 等待脚本自动编译（如未立即显示，可重载编辑器扩展或重启一次 IDE）。
3. 在场景或预制体中选中任意**带有父节点**的 `GWidget` 类 UI 节点，即可在 Inspector 的 **Position** 下方看到 **Anchor Presets**。

## 使用说明

- **展开/收起九宫格**：点击左侧方形图标或下方标签（如 `stretch/top ▼`）即可展开 4×4 锚点预设矩阵。
- **留边距拉伸**：将水平或垂直方向切换为 `stretch`，直接在右侧输入 `Left` / `Right` / `Top` / `Bottom` 边距，LayaAir 原生 `Position` 与 `Size` 会自动换算同步，且窗口适配依然保持拉伸效果。
- **多选支持**：同时选中多个带父节点的 UI 控件时，点击预设可批量应用。

## 概念对照：LayaAir 的 `Anchor` 与 Unity 的 `Pivot` / `Anchors`

从 Unity 转到 LayaAir 时最容易混淆的一点是：**LayaAir 里的 `Anchor`（`anchorX` / `anchorY`）本质上对应的是 Unity 的 `Pivot`，而不是 Unity 的 `Anchors`**：

| 作用说明 | Unity (`RectTransform`) | LayaAir (`GWidget` / `ui2`) | 本插件对应行为 |
| :--- | :--- | :--- | :--- |
| **相对父节点的对齐与拉伸约束** | **Anchors (`Min` / `Max`)** | **`Relation` (`relations`)** | 点击九宫格预设时自动写入相对父节点的 `relations` |
| **节点自身的定位原点 / 旋转缩放中心** | **Pivot (`X` / `Y`)**<br>*(下为 `0`，上为 `1`)* | **`Anchor` (`anchorX` / `anchorY`)**<br>*(上为 `0`，下为 `1`)* | 按住 **`Shift`**（或勾选「Also set Anchor」）同步设置 `anchorX` / `anchorY` |

- 在 LayaAir 中，节点的 `Position (x, y)` 定位、旋转与缩放都是围绕自身的 **`anchorX / anchorY`**（即 Unity 里的 **`Pivot`**）；而屏幕适配/贴边/拉伸是由 **`Relation`** 控制的（即 Unity 里的 **`Anchors`**）。
- 方向细节差异：Unity 的 `Pivot Y` 是**下 `0` 上 `1`**，而 LayaAir 的 `anchorY` 是**上 `0` 下 `1`**（左 `0` 右 `1` 两者一致）。在本插件中按住 `Shift` 点击 `top / middle / bottom`，会自动按 LayaAir 坐标系映射为 `0 / 0.5 / 1`。

## 目录结构

```text
laya-unity-anchor-presets/
├── docs/
│   └── images/
│       ├── anchor-presets-grid-en.png
│       └── inspector-preview.png
├── src/
│   └── editor/
│       ├── AnchorPresetsField.ts
│       └── AnchorPresetsInspector.ts
├── LICENSE
├── README.md
└── README_CN.md
```

## 开源协议

基于 [MIT](LICENSE) 协议开源。
