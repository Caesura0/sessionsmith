import type { PromptItem, PromptLibrary } from "../dataDictionary";
import { formatTags, parseTags } from "./promptTags";

/**
 * CSV export/import of the prompt library, designed for round-tripping through
 * a spreadsheet: export, edit rows (or add new ones), import to update.
 *
 * Columns: section, id, label, group, subgroup, tags, description, order
 *  - `tags` is a comma-delimited list inside one (quoted) cell.
 *  - Rows are matched to existing prompts by section + id. Unknown or blank ids add a new prompt.
 *  - A column missing from the file leaves that field untouched; a present-but-blank cell clears it.
 *  - Import never deletes prompts.
 */

export const CSV_COLUMNS = ["section", "id", "label", "group", "subgroup", "tags", "description", "order"] as const;
type Column = (typeof CSV_COLUMNS)[number];

/* ------------------------------ writing ------------------------------ */

function escapeCell(value: string): string {
    return /[",\r\n]|^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function libraryToCsv(library: PromptLibrary): string {
    const lines: string[] = [CSV_COLUMNS.join(",")];
    for (const [section, data] of Object.entries(library.sections)) {
        const items = [...data.items].sort((a, b) => a.sortOrder - b.sortOrder);
        items.forEach((item, index) => {
            const row: Record<Column, string> = {
                section,
                id: item.id,
                label: item.label,
                group: item.group ?? "",
                subgroup: item.subgroup ?? "",
                tags: formatTags(item.tags),
                description: item.description ?? "",
                order: String(index + 1),
            };
            lines.push(CSV_COLUMNS.map((c) => escapeCell(row[c])).join(","));
        });
    }
    // BOM so Excel opens the file as UTF-8.
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function downloadPromptCsv(library: PromptLibrary): void {
    const blob = new Blob([libraryToCsv(library)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sessionsmith-prompts-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/* ------------------------------ parsing ------------------------------ */

/** RFC 4180 style parser: quoted cells, escaped quotes, embedded delimiters and newlines. */
export function parseCsv(text: string, delimiter = ","): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') { cell += '"'; i++; }
                else inQuotes = false;
            } else {
                cell += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(cell); cell = "";
        } else if (ch === "\n" || ch === "\r") {
            if (ch === "\r" && text[i + 1] === "\n") i++;
            row.push(cell); cell = "";
            rows.push(row); row = [];
        } else {
            cell += ch;
        }
    }
    if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
    return rows;
}

function detectDelimiter(text: string): string {
    const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
    const commas = (firstLine.match(/,/g) ?? []).length;
    const semis = (firstLine.match(/;/g) ?? []).length;
    const tabs = (firstLine.match(/\t/g) ?? []).length;
    if (tabs > commas && tabs > semis) return "\t";
    return semis > commas ? ";" : ",";
}

/* ------------------------------ importing ------------------------------ */

export type CsvImportPlan = {
    added: number;
    updated: number;
    unchanged: number;
    errors: string[];
    /** Builds the resulting library; does not touch the store. */
    apply: (library: PromptLibrary) => PromptLibrary;
};

function slugify(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

type ParsedRow = { line: number; section: string; id: string; fields: Partial<Record<Column, string>> };

/**
 * Parses CSV text into a plan against `library`. Throws only when the file itself
 * is unusable (no header / missing required columns); bad rows are reported in `errors`.
 * `extraSections` lists valid section ids that don't have a library entry yet.
 */
export function planCsvImport(library: PromptLibrary, text: string, extraSections: string[] = []): CsvImportPlan {
    const clean = text.replace(/^\uFEFF/, "");
    const table = parseCsv(clean, detectDelimiter(clean));
    if (table.length === 0) throw new Error("The CSV file is empty.");

    const header = table[0].map((h) => h.trim().toLowerCase());
    const col = (name: Column) => header.indexOf(name);
    for (const required of ["section", "label"] as const) {
        if (col(required) === -1) throw new Error(`The CSV is missing a required "${required}" column.`);
    }

    const validSections = new Set([...Object.keys(library.sections), ...extraSections]);
    const errors: string[] = [];
    const parsed: ParsedRow[] = [];
    const seen = new Set<string>();

    table.slice(1).forEach((cells, idx) => {
        const line = idx + 2;
        if (cells.every((c) => c.trim() === "")) return; // blank line

        const fields: Partial<Record<Column, string>> = {};
        for (const c of CSV_COLUMNS) {
            const i = col(c);
            if (i !== -1) fields[c] = (cells[i] ?? "").trim();
        }
        const section = fields.section ?? "";
        const id = fields.id ?? "";

        if (!validSections.has(section)) { errors.push(`Row ${line}: unknown section "${section}".`); return; }
        if (!fields.label) { errors.push(`Row ${line}: label is empty.`); return; }
        if (fields.order && Number.isNaN(Number(fields.order))) { errors.push(`Row ${line}: order "${fields.order}" is not a number.`); return; }
        if (id) {
            const key = `${section}\u0000${id}`;
            if (seen.has(key)) { errors.push(`Row ${line}: duplicate id "${id}" in section "${section}".`); return; }
            seen.add(key);
        }
        parsed.push({ line, section, id, fields });
    });

    // Dry run to count outcomes; apply() repeats the same logic on whatever library it is given.
    const counts = { added: 0, updated: 0, unchanged: 0 };
    run(library, parsed, counts);

    return {
        ...counts,
        errors,
        apply: (lib) => run(lib, parsed, { added: 0, updated: 0, unchanged: 0 }),
    };
}

function run(library: PromptLibrary, rows: ParsedRow[], counts: { added: number; updated: number; unchanged: number }): PromptLibrary {
    const now = Date.now();
    // Working copies per section, with sortOrder rewritten to 1-based rank so it
    // matches the "order" column produced by the export.
    const work = new Map<string, PromptItem[]>();
    const changedSections = new Set<string>();

    const itemsFor = (section: string): PromptItem[] => {
        let items = work.get(section);
        if (!items) {
            const sorted = [...(library.sections[section]?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
            items = sorted.map((item, i) => ({ ...item, sortOrder: i + 1 }));
            work.set(section, items);
        }
        return items;
    };

    for (const row of rows) {
        const items = itemsFor(row.section);
        const idx = row.id ? items.findIndex((i) => i.id === row.id) : -1;
        const f = row.fields;
        // Placing at order N puts the prompt just before whatever currently holds N.
        const requestedOrder = f.order ? Number(f.order) : undefined;

        if (idx === -1) {
            const used = new Set(items.map((i) => i.id));
            const base = row.id || slugify(f.label!) || "item";
            let id = base;
            for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
            const maxOrder = items.length > 0 ? Math.max(...items.map((i) => i.sortOrder)) : 0;
            items.push({
                id,
                label: f.label!,
                group: f.group || undefined,
                subgroup: f.subgroup || undefined,
                tags: f.tags ? parseTags(f.tags) : undefined,
                description: f.description || undefined,
                createdAt: now,
                updatedAt: now,
                isCustom: true,
                sortOrder: requestedOrder !== undefined ? requestedOrder - 0.5 : maxOrder + 1,
            });
            counts.added++;
            changedSections.add(row.section);
            continue;
        }

        const cur = items[idx];
        const next: PromptItem = { ...cur, label: f.label! };
        if (f.group !== undefined) next.group = f.group || undefined;
        if (f.subgroup !== undefined) next.subgroup = f.subgroup || undefined;
        if (f.description !== undefined) next.description = f.description || undefined;
        if (f.tags !== undefined) next.tags = f.tags ? parseTags(f.tags) : undefined;
        const orderChanged = requestedOrder !== undefined && requestedOrder !== cur.sortOrder;
        if (orderChanged) next.sortOrder = requestedOrder! - 0.5;

        const changed =
            orderChanged ||
            next.label !== cur.label ||
            next.group !== cur.group ||
            next.subgroup !== cur.subgroup ||
            next.description !== cur.description ||
            formatTags(next.tags) !== formatTags(cur.tags);

        if (changed) {
            next.updatedAt = now;
            items[idx] = next;
            counts.updated++;
            changedSections.add(row.section);
        } else {
            counts.unchanged++;
        }
    }

    const sections: PromptLibrary["sections"] = { ...library.sections };
    for (const name of changedSections) {
        const indexed = work.get(name)!.map((item, position) => ({ item, position }));
        indexed.sort((a, b) => a.item.sortOrder - b.item.sortOrder || a.position - b.position);
        sections[name] = { section: name, items: indexed.map(({ item }, i) => ({ ...item, sortOrder: i })) };
    }
    return { ...library, sections };
}
