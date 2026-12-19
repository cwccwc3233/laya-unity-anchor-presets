import { AnchorPresetsFieldId } from "./AnchorPresetsField";

const AnchorPresetsProperty: IEditor.FPropertyDescriptor = {
    name: "_unityAnchorPresets",
    caption: "Anchor Presets",
    tips: "Unity-style RectTransform: 4x4 Anchor Presets grid on the left, synchronized Pos X/Y/Width/Height or Left/Top/Right/Bottom on the right.",
    catalog: "Basics",
    position: "after position",
    inspector: AnchorPresetsFieldId,
    serializable: false,
    allowMultipleObjects: true,
    disableReset: true,
    hidden: (_data, field) => !field.inspector.target?.parent
};

class AnchorPresetsInspector {
    private static readonly originalTypes = new Map<IEditor.FTypeDescriptor, IEditor.FTypeDescriptor>();

    /** 仅在 GWidget（GWidget / GImage / GButton 等 UI 节点）中插入统一后的 Anchor Presets（含四项 Rect 参数）。 */
    @IEditor.onLoad
    static addCenterOffsetProperty(): void {
        const registry = Editor.typeRegistry;
        const widgetType = registry.types.GWidget
            ?? registry.types["GUI.Widget"]
            ?? registry.getDerivedTypes(registry.types.Sprite).find(t => t.name === "GWidget" || t.name === "GUI.Widget");
        const baseTypes = [widgetType].filter(Boolean);
        for (const baseType of baseTypes) {
            const baseDescription = this.cloneType(baseType);
            baseDescription.properties = [...baseType.properties, AnchorPresetsProperty];
            this.originalTypes.set(baseDescription, baseType);

            // 派生类型的属性表缓存了基类字段，重新注册以刷新现有属性面板。
            for (const derivedType of registry.getDerivedTypes(baseType)) {
                this.originalTypes.set(this.cloneType(derivedType), derivedType);
            }
        }

        registry.addTypes(Array.from(this.originalTypes.keys()));
    }

    /** 扩展重载时还原本次替换的描述，保留其他扩展随后注册的类型。 */
    @IEditor.onUnload
    static restoreNodeTypes(): void {
        const registry = Editor.typeRegistry;
        const restoredTypes: IEditor.FTypeDescriptor[] = [];
        for (const [updatedType, originalType] of this.originalTypes) {
            if (registry.types[updatedType.name] === updatedType) {
                restoredTypes.push(this.cloneType(originalType));
            }
        }

        registry.addTypes(restoredTypes);
        this.originalTypes.clear();
    }

    private static cloneType(type: IEditor.FTypeDescriptor): IEditor.FTypeDescriptor {
        // 字符串键是类型配置，编辑器用 Symbol 存放继承缓存和旧版本标记。
        const copy = { ...type };
        for (const cacheKey of Object.getOwnPropertySymbols(copy)) {
            Reflect.deleteProperty(copy, cacheKey);
        }
        return copy;
    }
}
