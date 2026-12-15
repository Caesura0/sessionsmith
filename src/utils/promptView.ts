import type { PromptItem } from "../dataDictionary";

export type SortMode = "manual" | "az" | "za" | "newest" | "edited";
export type SourceFilter = "all" | "custom" | "default";

export const SORT_LABELS: Record<SortMode, string> = {
    manual: "Manual order",
    az: "A to Z",
    za: "Z to A",
    newest: "Newest first",
    edited: "Recently edited",
};

export type PromptFilters = {
    query: string;
    group: string; // "" = all
    tag: string; // "" = all
    source: SourceFilter;
};

export const EMPTY_FILTERS: PromptFilters = { query: "", group: "", tag: "", source: "all" };

export const NO_GROUP = "Other";

export function groupOf(item: PromptItem): string {
    return item.group ?? NO_GROUP;
}

export function hasActiveFilters(f: PromptFilters): boolean {
    return !!(f.query.trim() || f.group || f.tag || f.source !== "all");
}

export function filterItems(items: PromptItem[], f: PromptFilters): PromptItem[] {
    const q = f.query.trim().toLowerCase();
    const tag = f.tag.toLowerCase();
    return items.filter((o) => {
        if (f.group && groupOf(o) !== f.group) return false;
        if (tag && !(o.tags ?? []).some((t) => t.toLowerCase() === tag)) return false;
        if (f.source === "custom" && !o.isCustom) return false;
        if (f.source === "default" && o.isCustom) return false;
        if (!q) return true;
        return (
            o.label.toLowerCase().includes(q) ||
            (o.group?.toLowerCase().includes(q) ?? false) ||
            (o.subgroup?.toLowerCase().includes(q) ?? false) ||
            (o.description?.toLowerCase().includes(q) ?? false) ||
            (o.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
    });
}

/** Sorts a copy of the items. "manual" keeps the stored sortOrder. */
export function sortItems(items: PromptItem[], mode: SortMode): PromptItem[] {
    const arr = [...items];
    const byLabel = (a: PromptItem, b: PromptItem) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" });
    switch (mode) {
        case "az": return arr.sort(byLabel);
        case "za": return arr.sort((a, b) => byLabel(b, a));
        case "newest": return arr.sort((a, b) => b.createdAt - a.createdAt);
        case "edited": return arr.sort((a, b) => b.updatedAt - a.updatedAt);
        default: return arr.sort((a, b) => a.sortOrder - b.sortOrder);
    }
}

export type GroupedItems = {
    group: string;
    /** Items with no subgroup come first (subgroup === ""), then each named subgroup. */
    subgroups: { subgroup: string; items: PromptItem[] }[];
};

/** Groups by header then subheader, preserving the incoming (already sorted) order. */
export function groupItems(items: PromptItem[]): GroupedItems[] {
    const groups = new Map<string, Map<string, PromptItem[]>>();
    for (const item of items) {
        const g = groupOf(item);
        if (!groups.has(g)) groups.set(g, new Map());
        const subs = groups.get(g)!;
        const s = item.subgroup ?? "";
        if (!subs.has(s)) subs.set(s, []);
        subs.get(s)!.push(item);
    }
    return Array.from(groups.entries()).map(([group, subs]) => ({
        group,
        subgroups: Array.from(subs.entries())
            .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0)) // unnamed first, others keep first-seen order
            .map(([subgroup, items]) => ({ subgroup, items })),
    }));
}

export function collectGroups(items: PromptItem[]): string[] {
    return Array.from(new Set(items.map(groupOf))).sort((a, b) => a.localeCompare(b));
}

export function collectTags(items: PromptItem[]): string[] {
    const map = new Map<string, string>();
    for (const i of items) for (const t of i.tags ?? []) if (!map.has(t.toLowerCase())) map.set(t.toLowerCase(), t);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}
