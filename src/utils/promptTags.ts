/** Splits a comma-delimited string into clean tags. */
export function parseTags(input: string): string[] {
    return normalizeTags(input.split(",")) ?? [];
}

/** Trims, drops empties and removes case-insensitive duplicates (first spelling wins). Returns undefined when empty. */
export function normalizeTags(tags: string[]): string[] | undefined {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of tags) {
        const tag = raw.trim();
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(tag);
    }
    return out.length > 0 ? out : undefined;
}

export function formatTags(tags?: string[]): string {
    return (tags ?? []).join(", ");
}
