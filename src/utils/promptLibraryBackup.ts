import { useAppStore } from "../store/store";
import type { PromptLibrary, PromptItem } from "../dataDictionary";

/**
 * Prompt library backup/restore. The library lives in the Zustand store
 * (persisted to IndexedDB), so import/export go through the store rather
 * than localStorage.
 */

export function exportPromptLibrary(): void {
    const library = useAppStore.getState().library;
    if (!isValidLibrary(library)) {
        throw new Error("The prompt library is missing or invalid.");
    }

    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const filename = `prompt-library-${yyyy}-${mm}-${dd}.json`;

    const blob = new Blob([JSON.stringify(library, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function isValidItem(item: unknown): item is PromptItem {
    if (!item || typeof item !== "object") return false;
    const i = item as Record<string, unknown>;
    return (
        typeof i.id === "string" &&
        typeof i.label === "string" &&
        typeof i.createdAt === "number" &&
        typeof i.updatedAt === "number" &&
        typeof i.isCustom === "boolean" &&
        typeof i.sortOrder === "number"
    );
}

function isValidLibrary(data: unknown): data is PromptLibrary {
    if (!data || typeof data !== "object") return false;
    const lib = data as { version?: unknown; sections?: Record<string, { section?: unknown; items?: unknown }> };
    if (lib.version !== 1 || !lib.sections || typeof lib.sections !== "object") return false;

    const { interventions, observations } = lib.sections;
    if (!interventions || !observations) return false;
    if (interventions.section !== "interventions" || observations.section !== "observations") return false;

    // Every section present must be well formed.
    return Object.values(lib.sections).every(
        (sec) => !!sec && Array.isArray(sec.items) && sec.items.every(isValidItem)
    );
}

function mergeItems(
    existingItems: PromptItem[],
    incomingItems: PromptItem[]
): { merged: PromptItem[]; added: number; updated: number; kept: number } {
    let added = 0;
    let updated = 0;
    let kept = 0;

    const existingMap = new Map(existingItems.map(i => [i.id, i]));
    const mergedMap = new Map<string, PromptItem>();

    // Process incoming
    for (const inc of incomingItems) {
        const ext = existingMap.get(inc.id);
        if (!ext) {
            mergedMap.set(inc.id, inc);
            added++;
        } else {
            if (inc.updatedAt >= ext.updatedAt) {
                mergedMap.set(inc.id, inc);
                updated++;
            } else {
                mergedMap.set(ext.id, ext);
                kept++;
            }
        }
    }

    // Add any existing that weren't in incoming
    for (const ext of existingItems) {
        if (!mergedMap.has(ext.id)) {
            mergedMap.set(ext.id, ext);
            kept++;
        }
    }

    // Convert to array and sort
    const mergedArr = Array.from(mergedMap.values());
    mergedArr.sort((a, b) => {
        const groupA = a.group || "";
        const groupB = b.group || "";
        if (groupA < groupB) return -1;
        if (groupA > groupB) return 1;

        if (a.sortOrder < b.sortOrder) return -1;
        if (a.sortOrder > b.sortOrder) return 1;

        if (a.label < b.label) return -1;
        if (a.label > b.label) return 1;

        return 0;
    });

    // Normalize sortOrder
    mergedArr.forEach((item, index) => {
        item.sortOrder = index;
    });

    return { merged: mergedArr, added, updated, kept };
}

type SectionCounts = { added: number; updated: number; kept: number; total: number };

export type ImportSummary = {
    mode: "merge" | "replace";
    interventions: SectionCounts;
    observations: SectionCounts;
};

function countsFor(library: PromptLibrary, section: string): SectionCounts {
    const total = library.sections[section]?.items.length ?? 0;
    return { added: total, updated: 0, kept: 0, total };
}

export async function importPromptLibrary(file: File, mode: "merge" | "replace"): Promise<ImportSummary> {
    const text = await file.text();
    let incoming: unknown;
    try {
        incoming = JSON.parse(text);
    } catch {
        throw new Error("This file is not a valid JSON document.");
    }

    if (!isValidLibrary(incoming)) {
        throw new Error("This file is not a valid Prompt Library v1 backup.");
    }

    const store = useAppStore.getState();

    if (mode === "replace") {
        store.setLibrary(incoming);
        return {
            mode: "replace",
            interventions: countsFor(incoming, "interventions"),
            observations: countsFor(incoming, "observations"),
        };
    }

    // Merge: combine every section from both libraries.
    const existing = store.library;
    const sections: PromptLibrary["sections"] = { ...existing.sections };
    const summaries: Record<string, SectionCounts> = {};

    for (const key of Object.keys(incoming.sections)) {
        const result = mergeItems(existing.sections[key]?.items ?? [], incoming.sections[key].items);
        sections[key] = { section: key, items: result.merged };
        summaries[key] = { added: result.added, updated: result.updated, kept: result.kept, total: result.merged.length };
    }

    store.setLibrary({ version: 1, sections });

    const empty: SectionCounts = { added: 0, updated: 0, kept: 0, total: 0 };
    return {
        mode: "merge",
        interventions: summaries.interventions ?? empty,
        observations: summaries.observations ?? empty,
    };
}
