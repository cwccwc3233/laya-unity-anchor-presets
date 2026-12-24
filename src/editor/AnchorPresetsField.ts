const { createElement, useEffect, useState } = IEditor.require("react");

export const AnchorPresetsFieldId = "LayaUnityAnchorPresets.Field";

export type HorizontalPreset = "left" | "center" | "right" | "stretch";
export type VerticalPreset = "top" | "middle" | "bottom" | "stretch";

const HorizontalPresets: readonly HorizontalPreset[] = ["left", "center", "right", "stretch"];
const VerticalPresets: readonly VerticalPreset[] = ["top", "middle", "bottom", "stretch"];

const HorizontalRelationCode: Record<HorizontalPreset, number> = {
    left: 3,      // Left_Left
    center: 6,    // Center_Center
    right: 9,     // Right_Right
    stretch: 1    // Width
};

const VerticalRelationCode: Record<VerticalPreset, number> = {
    top: 10,      // Top_Top
    middle: 13,   // Middle_Middle
    bottom: 16,   // Bottom_Bottom
    stretch: 2    // Height
};

interface IAnchorPresetCellProps {
    h: HorizontalPreset;
    v: VerticalPreset;
    active: boolean;
    onSelect: (h: HorizontalPreset, v: VerticalPreset, shiftKey: boolean, altKey: boolean) => void;
}

/** 渲染单个类似 Unity Anchor Presets 的小方框图标按钮。 */
function AnchorPresetIcon({ h, v, active, onSelect }: IAnchorPresetCellProps) {
    const isStretchH = h === "stretch";
    const isStretchV = v === "stretch";

    const boxStyle: Record<string, string | number> = {
        position: "relative",
        width: "26px",
        height: "26px",
        border: active ? "1px solid #d9d9d9" : "1px solid #5a5a5a",
        background: active ? "#3a4554" : "#2b2b2b",
        borderRadius: "2px",
        cursor: "pointer",
        padding: 0,
        boxSizing: "border-box"
    };

    const innerRectStyle: Record<string, string | number> = {
        position: "absolute",
        left: "6px",
        top: "6px",
        width: "12px",
        height: "12px",
        border: "1px solid #8a8a8a",
        boxSizing: "border-box"
    };

    const children: unknown[] = [createElement("span", { key: "inner", style: innerRectStyle })];

    // 水平参考线（红线）
    if (!isStretchH) {
        const lineX = h === "left" ? "3px" : h === "center" ? "12px" : "21px";
        children.push(createElement("span", {
            key: "vline",
            style: {
                position: "absolute",
                left: lineX,
                top: "2px",
                width: "1px",
                height: "20px",
                background: "#c94a4a"
            }
        }));
    }

    // 垂直参考线（红线）
    if (!isStretchV) {
        const lineY = v === "top" ? "3px" : v === "middle" ? "12px" : "21px";
        children.push(createElement("span", {
            key: "hline",
            style: {
                position: "absolute",
                left: "2px",
                top: lineY,
                width: "20px",
                height: "1px",
                background: "#c94a4a"
            }
        }));
    }

    // 拉伸蓝色双向箭头提示
    if (isStretchH || isStretchV) {
        const symbol = isStretchH && isStretchV ? "✛" : isStretchH ? "↔" : "↕";
        children.push(createElement("span", {
            key: "arrow",
            style: {
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#38b6ff",
                fontSize: "12px",
                fontWeight: 700,
                lineHeight: "1"
            }
        }, symbol));
    } else {
        const dotX = h === "left" ? "2px" : h === "center" ? "11px" : "20px";
        const dotY = v === "top" ? "2px" : v === "middle" ? "11px" : "20px";
        children.push(createElement("span", {
            key: "dot",
            style: {
                position: "absolute",
                left: dotX,
                top: dotY,
                width: "3px",
                height: "3px",
                borderRadius: "50%",
                background: "#f2c94c"
            }
        }));
    }

    return createElement("button", {
        type: "button",
        title: `${h} / ${v}\nClick: Set Relation\nShift+Click: Also set Anchor\nAlt+Click: Also set Position / Stretch`,
        style: boxStyle,
        onClick: (event: MouseEvent) => {
            event.stopPropagation();
            onSelect(h, v, Boolean(event.shiftKey), Boolean(event.altKey));
        }
    }, ...children);
}

const PresetCache = new WeakMap<object, { h: HorizontalPreset; v: VerticalPreset }>();
const PresetListeners = new Set<() => void>();
const HorizontalStretchRelationCodes = new Set<number>([1, 17, 18, 19, 20, 100]);
const VerticalStretchRelationCodes = new Set<number>([2, 21, 22, 23, 24, 100]);
const SceneSyncTimeoutMs = 250;
let isApplyingPreset = false;
let isSyncingNodes = false;

export function subscribePresetChanges(listener: () => void): () => void {
    PresetListeners.add(listener);
    return () => PresetListeners.delete(listener);
}

function hasAnyRelationCode(relations: unknown, targetCodes: ReadonlySet<number>): boolean {
    if (!Array.isArray(relations)) {
        return false;
    }
    for (const rel of relations) {
        const data = (rel as { data?: unknown })?.data;
        if (!Array.isArray(data)) {
            continue;
        }
        for (let i = 0; i < data.length; i += 2) {
            if (targetCodes.has(data[i] as number)) {
                return true;
            }
        }
    }
    return false;
}

/** 收集节点及其全部祖先节点，用于在读取或拉伸计算前同步场景进程中的实时尺寸。 */
function collectNodeHierarchyChain(startNode: IEditor.IMyNode | undefined): IEditor.IMyNode[] {
    const chain: IEditor.IMyNode[] = [];
    let cursor: IEditor.IMyNode | undefined = startNode;
    while (cursor) {
        chain.push(cursor);
        cursor = cursor.parent;
    }
    return chain;
}

/** 从场景进程同步节点列表的最新计算属性（含 Relation 拉伸后的真实宽高），带超时兜底防止异步卡死。 */
async function syncNodesWithScene(nodes: ReadonlyArray<IEditor.IMyNode>): Promise<void> {
    if (!nodes.length || typeof Editor.scene?.syncNodes !== "function") {
        return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    isSyncingNodes = true;
    try {
        await Promise.race([
            Editor.scene.syncNodes(nodes),
            new Promise<void>(resolve => {
                timer = setTimeout(resolve, SceneSyncTimeoutMs);
            })
        ]);
    } catch {
        // 忽略偶发场景同步异常，回退使用本地节点属性。
    } finally {
        if (timer !== undefined) {
            clearTimeout(timer);
        }
        isSyncingNodes = false;
    }
}

function readNodeDimension(targetNode: IEditor.IMyNode, propName: "width" | "height"): number | undefined {
    const dynamicNode = targetNode as unknown as {
        props?: Record<string, unknown>;
        getPropertyValue?: (name: string) => unknown;
        width?: unknown;
        height?: unknown;
    };
    const fromProps = dynamicNode.props?.[propName];
    if (typeof fromProps === "number" && Number.isFinite(fromProps)) {
        return fromProps;
    }
    const fromGetter = dynamicNode.getPropertyValue?.(propName);
    if (typeof fromGetter === "number" && Number.isFinite(fromGetter)) {
        return fromGetter;
    }
    const direct = dynamicNode[propName];
    if (typeof direct === "number" && Number.isFinite(direct)) {
        return direct;
    }
    return undefined;
}

/** 解析节点实际宽高，兼容父节点通过 Relations 拉伸或预制体实例未覆写 width/height 的情况。 */
function resolveNodeSize(targetNode: IEditor.IMyNode | undefined, visited = new Set<IEditor.IMyNode>()): { width: number; height: number } {
    if (!targetNode || visited.has(targetNode)) {
        return { width: 0, height: 0 };
    }
    visited.add(targetNode);

    const rawW = readNodeDimension(targetNode, "width");
    const rawH = readNodeDimension(targetNode, "height");
    let width = rawW !== undefined ? rawW : 0;
    let height = rawH !== undefined ? rawH : 0;

    const parentNode = targetNode.parent;
    const relations = targetNode.props?.relations;
    const needW = width <= 0 && (rawW === undefined || hasAnyRelationCode(relations, HorizontalStretchRelationCodes));
    const needH = height <= 0 && (rawH === undefined || hasAnyRelationCode(relations, VerticalStretchRelationCodes));

    if ((needW || needH) && parentNode) {
        const parentSize = resolveNodeSize(parentNode, visited);
        if (needW && parentSize.width > 0) {
            width = parentSize.width;
        }
        if (needH && parentSize.height > 0) {
            height = parentSize.height;
        }
    }
    return { width, height };
}

/** 当节点没有 relations（如普通 Sprite）时，根据其当前位置与尺寸反推最接近的对齐预设。 */
function inferPresetFromGeometry(node: IEditor.IMyNode): { h: HorizontalPreset; v: VerticalPreset } | null {
    const parent = node?.parent;
    if (!parent) {
        return null;
    }
    const parentSize = resolveNodeSize(parent);
    const parentW = parentSize.width;
    const parentH = parentSize.height;
    if (parentW <= 0 || parentH <= 0) {
        return null;
    }
    const w = node.props?.width ?? 0;
    const h = node.props?.height ?? 0;
    const ax = node.props?.anchorX ?? 0;
    const ay = node.props?.anchorY ?? 0;
    const leftEdge = (node.props?.x ?? 0) - ax * w;
    const topEdge = (node.props?.y ?? 0) - ay * h;
    const eps = 1.5;

    let hp: HorizontalPreset = "left";
    if (Math.abs(w - parentW) <= eps && Math.abs(leftEdge) <= eps) {
        hp = "stretch";
    } else if (Math.abs(leftEdge + w * 0.5 - parentW * 0.5) <= eps) {
        hp = "center";
    } else if (Math.abs(leftEdge + w - parentW) <= eps) {
        hp = "right";
    }

    let vp: VerticalPreset = "top";
    if (Math.abs(h - parentH) <= eps && Math.abs(topEdge) <= eps) {
        vp = "stretch";
    } else if (Math.abs(topEdge + h * 0.5 - parentH * 0.5) <= eps) {
        vp = "middle";
    } else if (Math.abs(topEdge + h - parentH) <= eps) {
        vp = "bottom";
    }
    return { h: hp, v: vp };
}

function readCachedPreset(node: IEditor.IMyNode): { h: HorizontalPreset; v: VerticalPreset } | null {
    if (PresetCache.has(node)) {
        return PresetCache.get(node)!;
    }
    if (node?.id && typeof localStorage !== "undefined") {
        try {
            const raw = localStorage.getItem(`laya.anchorPreset.${node.id}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.h && parsed?.v) {
                    PresetCache.set(node, parsed);
                    return parsed;
                }
            }
        } catch {
            // 忽略存储读取异常。
        }
    }
    return null;
}

function writeCachedPreset(node: IEditor.IMyNode, preset: { h: HorizontalPreset; v: VerticalPreset }): void {
    PresetCache.set(node, preset);
    if (node?.id && typeof localStorage !== "undefined") {
        try {
            localStorage.setItem(`laya.anchorPreset.${node.id}`, JSON.stringify(preset));
        } catch {
            // 忽略存储写入异常。
        }
    }
}

/** 从节点当前 Relations 或缓存预设读取已匹配的水平/垂直预设。 */
export function detectCurrentPreset(node: IEditor.IMyNode): { h: HorizontalPreset; v: VerticalPreset } {
    const relations = node?.props?.relations;
    const parent = node?.parent;
    const parentId = parent?.id;
    let h: HorizontalPreset = "left";
    let v: VerticalPreset = "top";
    let foundRelation = false;

    if (Array.isArray(relations)) {
        for (const rel of relations) {
            if (!rel) {
                continue;
            }
            const target = rel.target;
            const matchesParent = !target || target === parent || target?.id === parentId || target?._$ref === parentId;
            if (!matchesParent) {
                continue;
            }
            const data: number[] = Array.isArray(rel.data) ? rel.data : [];
            for (let i = 0; i < data.length; i += 2) {
                const code = data[i];
                if (code === 100) {
                    h = "stretch";
                    v = "stretch";
                    foundRelation = true;
                } else if (code === 1 || code === 20) {
                    h = "stretch";
                    foundRelation = true;
                } else if (code === 3 && h !== "stretch") {
                    h = "left";
                    foundRelation = true;
                } else if (code === 6 && h !== "stretch") {
                    h = "center";
                    foundRelation = true;
                } else if (code === 9 && h !== "stretch") {
                    h = "right";
                    foundRelation = true;
                } else if (code === 2 || code === 24) {
                    v = "stretch";
                    foundRelation = true;
                } else if (code === 10 && v !== "stretch") {
                    v = "top";
                    foundRelation = true;
                } else if (code === 13 && v !== "stretch") {
                    v = "middle";
                    foundRelation = true;
                } else if (code === 16 && v !== "stretch") {
                    v = "bottom";
                    foundRelation = true;
                }
            }
        }
    }
    if (!foundRelation && node) {
        return readCachedPreset(node) ?? inferPresetFromGeometry(node) ?? { h, v };
    }
    return { h, v };
}

function getHorizontalRelationCodes(h: HorizontalPreset): number[] {
    return [HorizontalRelationCode[h], 0];
}

function getVerticalRelationCodes(v: VerticalPreset): number[] {
    return [VerticalRelationCode[v], 0];
}

function normalizeZero(value: number): number {
    return Math.abs(value) < 1e-6 ? 0 : value;
}

function getAnchorOriginRatioH(h: HorizontalPreset): number {
    return h === "left" ? 0 : h === "right" ? 1 : 0.5;
}

function getAnchorOriginRatioV(v: VerticalPreset): number {
    return v === "top" ? 0 : v === "bottom" ? 1 : 0.5;
}

function AnchorPresetsPanel({ field }: { field: IEditor.PropertyField }) {
    const [open, setOpen] = useState(false);
    const [autoAnchor, setAutoAnchor] = useState(false);
    const [autoPosition, setAutoPosition] = useState(true);
    const [, setRevision] = useState(0);

    const node: IEditor.IMyNode | undefined = field.inspector.target;
    const parent: IEditor.IMyNode | undefined = node?.parent;
    useEffect(() => {
        if (!node) {
            return;
        }
        let disposed = false;
        let rafId = 0;
        const scheduleRefresh = (): void => {
            if (disposed) {
                return;
            }
            setRevision((rev: number) => rev + 1);
            if (typeof requestAnimationFrame === "function") {
                if (rafId) {
                    cancelAnimationFrame(rafId);
                }
                rafId = requestAnimationFrame(() => {
                    rafId = 0;
                    if (!disposed) {
                        setRevision((rev: number) => rev + 1);
                    }
                });
            }
        };

        const syncAndRefresh = async (): Promise<void> => {
            if (isSyncingNodes || disposed) {
                return;
            }
            await syncNodesWithScene(collectNodeHierarchyChain(node));
            if (!disposed) {
                scheduleRefresh();
            }
        };

        const isAncestor = (candidate: IEditor.IMyNode): boolean => {
            let cursor: IEditor.IMyNode | undefined = parent;
            while (cursor) {
                if (cursor === candidate) {
                    return true;
                }
                cursor = cursor.parent;
            }
            return false;
        };

        // 初次选中子节点时立即向场景进程同步父级与祖先节点尺寸，避免未点过父节点前 props 宽高仍是旧值。
        void syncAndRefresh();

        const unsubscribePresets = subscribePresetChanges(() => {
            if (!disposed) {
                setRevision((rev: number) => rev + 1);
            }
        });
        const nodeChanged = Editor.sceneManager.onNodeChanged;
        function handleNodeChanged(changedNode: IEditor.IMyNode, path: ReadonlyArray<string>): void {
            if (disposed) {
                return;
            }
            if (changedNode === node) {
                const lastProp = path?.[path.length - 1];
                // 仅当 Relations 被外部修改时才清除缓存的 Anchor Preset；调整 x/y/width/height 绝不应改变拉伸预设（与 Unity 一致）
                if (!isApplyingPreset && lastProp === "relations") {
                    PresetCache.delete(node);
                    if (node.id && typeof localStorage !== "undefined") {
                        try {
                            localStorage.removeItem(`laya.anchorPreset.${node.id}`);
                        } catch {
                            // 忽略存储异常。
                        }
                    }
                    for (const listener of PresetListeners) {
                        listener();
                    }
                }
                scheduleRefresh();
                return;
            }
            if (isAncestor(changedNode)) {
                // 父节点或祖先节点尺寸/关联变化后，先同步场景里 Laya Relation 回写后的最新父级尺寸再刷新面板。
                void syncAndRefresh();
            }
        }
        nodeChanged.add(handleNodeChanged);
        return () => {
            disposed = true;
            nodeChanged.remove(handleNodeChanged);
            unsubscribePresets();
            if (rafId && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(rafId);
            }
        };
    }, [node, parent]);
    if (!node || !parent) {
        return null;
    }

    const current = detectCurrentPreset(node);
    const isStretchH = current.h === "stretch";
    const isStretchV = current.v === "stretch";
    const readonly = Boolean(field.react?.readonly);

    const parentSize = resolveNodeSize(parent);
    const parentW = parentSize.width;
    const parentH = parentSize.height;
    const x = Number(field.target.getPropertyValue("x") ?? node.props?.x ?? 0);
    const y = Number(field.target.getPropertyValue("y") ?? node.props?.y ?? 0);
    const width = Number(field.target.getPropertyValue("width") ?? node.props?.width ?? 0);
    const height = Number(field.target.getPropertyValue("height") ?? node.props?.height ?? 0);
    const anchorX = Number(field.target.getPropertyValue("anchorX") ?? node.props?.anchorX ?? 0);
    const anchorY = Number(field.target.getPropertyValue("anchorY") ?? node.props?.anchorY ?? 0);

    const leftEdge = x - anchorX * width;
    const rightMargin = parentW - (leftEdge + width);
    const topEdge = y - anchorY * height;
    const bottomMargin = parentH - (topEdge + height);

    const anchorOriginX = parentW * getAnchorOriginRatioH(current.h);
    const anchorOriginY = parentH * getAnchorOriginRatioV(current.v);

    function setNumericProp(propName: string, nextValue: number): boolean {
        if (readonly || !Number.isFinite(nextValue)
            || !field.target.validate(field.target.data, nextValue, field.target.getProperty(propName))) {
            return false;
        }
        isApplyingPreset = true;
        try {
            if (node) {
                writeCachedPreset(node, current);
            }
            field.target.setPropertyValue(propName, nextValue);
            return true;
        } finally {
            isApplyingPreset = false;
        }
    }

    function commitPosX(nextPosX: number): boolean {
        return setNumericProp("x", anchorOriginX + nextPosX);
    }

    function commitPosY(nextPosY: number): boolean {
        return setNumericProp("y", anchorOriginY - nextPosY);
    }

    function commitWidth(nextWidth: number): boolean {
        return setNumericProp("width", Math.max(0, nextWidth));
    }

    function commitHeight(nextHeight: number): boolean {
        return setNumericProp("height", Math.max(0, nextHeight));
    }

    function commitLeft(nextLeft: number): boolean {
        const nextWidth = Math.max(0, parentW - nextLeft - rightMargin);
        const nextX = nextLeft + anchorX * nextWidth;
        const okW = setNumericProp("width", nextWidth);
        const okX = setNumericProp("x", nextX);
        return okW && okX;
    }

    function commitRight(nextRight: number): boolean {
        const nextWidth = Math.max(0, parentW - leftEdge - nextRight);
        const nextX = leftEdge + anchorX * nextWidth;
        const okW = setNumericProp("width", nextWidth);
        const okX = setNumericProp("x", nextX);
        return okW && okX;
    }

    function commitTop(nextTop: number): boolean {
        const nextHeight = Math.max(0, parentH - nextTop - bottomMargin);
        const nextY = nextTop + anchorY * nextHeight;
        const okH = setNumericProp("height", nextHeight);
        const okY = setNumericProp("y", nextY);
        return okH && okY;
    }

    function commitBottom(nextBottom: number): boolean {
        const nextHeight = Math.max(0, parentH - topEdge - nextBottom);
        const nextY = topEdge + anchorY * nextHeight;
        const okH = setNumericProp("height", nextHeight);
        const okY = setNumericProp("y", nextY);
        return okH && okY;
    }

    async function applyPreset(h: HorizontalPreset, v: VerticalPreset, shiftKey: boolean, altKey: boolean): Promise<void> {
        if (field.react?.readonly || !node || !parent || isApplyingPreset) {
            return;
        }
        isApplyingPreset = true;
        try {
            // 先从场景进程同步父级与祖先节点最新宽高，防止未单独点击过父对象时读到旧尺寸导致拉伸不准。
            await syncNodesWithScene(collectNodeHierarchyChain(node));
            if (field.inspector?.target !== node) {
                return;
            }

            const latestParentSize = resolveNodeSize(parent);
            const targetParentW = latestParentSize.width > 0 ? latestParentSize.width : parentW;
            const targetParentH = latestParentSize.height > 0 ? latestParentSize.height : parentH;

            const applyShift = shiftKey || autoAnchor;
            const applyAlt = altKey || autoPosition;

            const curRelations = field.target.getPropertyValue("relations") ?? node.props?.relations;
            let nextAnchorX = Number(field.target.getPropertyValue("anchorX") ?? node.props?.anchorX ?? 0);
            let nextAnchorY = Number(field.target.getPropertyValue("anchorY") ?? node.props?.anchorY ?? 0);
            let nextWidth = Number(field.target.getPropertyValue("width") ?? node.props?.width ?? 0);
            let nextHeight = Number(field.target.getPropertyValue("height") ?? node.props?.height ?? 0);

            const applyChanges = (): void => {
                // 1. 先设置 Anchor 与坐标/尺寸，避免旧 Relation 在修改坐标时反向拉扯或覆盖。
                if (applyShift) {
                    nextAnchorX = h === "left" ? 0 : h === "right" ? 1 : 0.5;
                    nextAnchorY = v === "top" ? 0 : v === "bottom" ? 1 : 0.5;
                    field.target.setPropertyValue("anchorX", nextAnchorX);
                    field.target.setPropertyValue("anchorY", nextAnchorY);
                }

                // 2. Alt 或勾选「同时贴合位置/拉伸」：同步将节点位置贴齐到对应边缘/中心，或按父节点实时尺寸拉伸。
                if (applyAlt) {
                    if (h === "stretch") {
                        nextWidth = targetParentW;
                        field.target.setPropertyValue("width", nextWidth);
                        field.target.setPropertyValue("x", nextAnchorX * nextWidth);
                    } else if (h === "left") {
                        field.target.setPropertyValue("x", nextAnchorX * nextWidth);
                    } else if (h === "center") {
                        field.target.setPropertyValue("x", targetParentW * 0.5 + (nextAnchorX - 0.5) * nextWidth);
                    } else if (h === "right") {
                        field.target.setPropertyValue("x", targetParentW - (1 - nextAnchorX) * nextWidth);
                    }

                    if (v === "stretch") {
                        nextHeight = targetParentH;
                        field.target.setPropertyValue("height", nextHeight);
                        field.target.setPropertyValue("y", nextAnchorY * nextHeight);
                    } else if (v === "top") {
                        field.target.setPropertyValue("y", nextAnchorY * nextHeight);
                    } else if (v === "middle") {
                        field.target.setPropertyValue("y", targetParentH * 0.5 + (nextAnchorY - 0.5) * nextHeight);
                    } else if (v === "bottom") {
                        field.target.setPropertyValue("y", targetParentH - (1 - nextAnchorY) * nextHeight);
                    }
                }

                // 3. 最后写入相对父节点的对齐/拉伸 Relations，让 Laya Relation 基于新位置记录偏移。
                if (field.target.getProperty("relations") && parent.id) {
                    const existing: Array<{ _$type?: string; target?: { _$ref?: string; id?: string }; data?: number[] }> =
                        Array.isArray(curRelations) ? curRelations : [];
                    const filtered = existing.filter(r => r?.target !== parent && r?.target?.id !== parent.id && r?.target?._$ref !== parent.id);
                    filtered.push({
                        _$type: "Relation",
                        target: { _$ref: parent.id },
                        data: [...getHorizontalRelationCodes(h), ...getVerticalRelationCodes(v)]
                    });
                    field.target.setPropertyValue("relations", filtered);
                }
            };

            if (typeof Editor.scene?.runBatch === "function") {
                Editor.scene.runBatch(applyChanges);
            } else {
                applyChanges();
            }

            const selectedNodes = (Editor.scene?.getSelection("node") as ReadonlyArray<IEditor.IMyNode> | undefined)
                ?.filter(item => Boolean(item?.parent)) ?? [node];
            const nextPreset = { h, v };
            for (const selected of selectedNodes) {
                writeCachedPreset(selected, nextPreset);
            }
            for (const listener of PresetListeners) {
                listener();
            }
            await syncNodesWithScene([node]);
            if (field.inspector?.target === node) {
                setRevision((rev: number) => rev + 1);
            }
        } finally {
            isApplyingPreset = false;
        }
    }

    function renderRectParam(label: string, value: number, onCommit: (val: number) => boolean) {
        return createElement("div", {
            style: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }
        },
            createElement("span", {
                style: { fontSize: "10px", color: "#a8b0bc", lineHeight: "1.1" }
            }, label),
            createElement(IEditor.React.NumericInput, {
                className: "inspector-inline-number",
                value: normalizeZero(value),
                step: 1,
                fractionDigits: 2,
                disabled: readonly,
                onCommit
            })
        );
    }

    const headerButton = createElement("div", {
        style: { display: "flex", alignItems: "flex-start", gap: "10px", width: "100%" }
    },
        createElement("div", {
            style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "3px", flexShrink: 0, paddingTop: "2px" }
        },
            createElement(AnchorPresetIcon, {
                h: current.h,
                v: current.v,
                active: open,
                onSelect: () => setOpen((prev: boolean) => !prev)
            }),
            createElement("span", {
                style: { fontSize: "10px", color: "#b8b8b8", cursor: "pointer", whiteSpace: "nowrap" },
                onClick: () => setOpen((prev: boolean) => !prev)
            }, `${current.h}/${current.v}${open ? " ▲" : " ▼"}`)
        ),
        createElement("div", {
            style: {
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "4px 6px",
                flex: 1,
                minWidth: 0
            }
        },
            isStretchH
                ? renderRectParam("Left", leftEdge, commitLeft)
                : renderRectParam("Pos X", x - anchorOriginX, commitPosX),
            isStretchV
                ? renderRectParam("Top", topEdge, commitTop)
                : renderRectParam("Pos Y", -(y - anchorOriginY), commitPosY),
            isStretchH
                ? renderRectParam("Right", rightMargin, commitRight)
                : renderRectParam("Width", width, commitWidth),
            isStretchV
                ? renderRectParam("Bottom", bottomMargin, commitBottom)
                : renderRectParam("Height", height, commitHeight)
        )
    );

    if (!open) {
        return headerButton;
    }

    const gridRows: unknown[] = [
        createElement("div", {
            key: "tips",
            style: { display: "flex", gap: "10px", fontSize: "10px", color: "#b8c0cc", marginBottom: "6px", alignItems: "center" }
        },
            createElement("label", { style: { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" } },
                createElement("input", {
                    type: "checkbox",
                    checked: autoAnchor,
                    onChange: (e: Event) => setAutoAnchor(Boolean((e.target as HTMLInputElement).checked))
                }),
                "Also set Anchor (Shift)"
            ),
            createElement("label", { style: { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" } },
                createElement("input", {
                    type: "checkbox",
                    checked: autoPosition,
                    onChange: (e: Event) => setAutoPosition(Boolean((e.target as HTMLInputElement).checked))
                }),
                "Also set Position (Alt)"
            )
        ),
        createElement("div", {
            key: "col-headers",
            style: {
                display: "grid",
                gridTemplateColumns: "36px repeat(4, 28px)",
                gap: "4px",
                alignItems: "center",
                marginBottom: "4px",
                fontSize: "10px",
                color: "#9e9e9e",
                textAlign: "center"
            }
        },
            createElement("span", { key: "empty" }),
            ...HorizontalPresets.map(h => createElement("span", { key: h }, h))
        )
    ];

    for (const v of VerticalPresets) {
        gridRows.push(createElement("div", {
            key: `row-${v}`,
            style: {
                display: "grid",
                gridTemplateColumns: "36px repeat(4, 28px)",
                gap: "4px",
                alignItems: "center",
                marginBottom: "4px"
            }
        },
            createElement("span", {
                key: "label",
                style: { fontSize: "10px", color: "#9e9e9e", textAlign: "right", paddingRight: "4px" }
            }, v),
            ...HorizontalPresets.map(h => createElement(AnchorPresetIcon, {
                key: `${h}-${v}`,
                h,
                v,
                active: current.h === h && current.v === v,
                onSelect: applyPreset
            }))
        ));
    }

    return createElement("div", null,
        headerButton,
        createElement("div", {
            style: {
                marginTop: "6px",
                padding: "8px",
                background: "#232323",
                border: "1px solid #444",
                borderRadius: "4px",
                width: "fit-content"
            }
        }, ...gridRows)
    );
}

@IEditor.inspectorField(AnchorPresetsFieldId)
export class AnchorPresetsField extends IEditor.PropertyField {
    create(): IEditor.IPropertyFieldCreateResult {
        this.watchProps.push("relations", "anchorX", "anchorY", "x", "y", "width", "height");
        this.memberProps.length = 0;
        return {};
    }

    render() {
        return createElement(AnchorPresetsPanel, { field: this });
    }
}
