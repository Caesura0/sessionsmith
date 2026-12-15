import { useState, useEffect, useMemo } from "react";
import { Copy, Eye, EyeOff, Printer, Trash2, Edit3, ArrowUp, ArrowDown } from "lucide-react";
import { FullScreenPicker } from "../components/FullScreenPicker";
import { usePromptLibrary } from "../hooks/usePromptLibrary";
import { useNoteDraft } from "../hooks/useNoteDraft";
import { useNoteTemplate } from "../hooks/useNoteTemplate";
import { resolveSelectedLabels } from "../utils/resolveSelections";
import { createEmptyNoteDraft } from "../dataDictionary";
import { InlineSessionLine } from "../components/InlineSessionLine";
import { PrintableNote, type NoteData } from "../components/PrintableNote";
import { copyNoteToClipboard } from "../utils/clipboard";
import { buildNoteHTML } from "../utils/noteFormat"; // for preview
import { toast } from "sonner";
import { useModalStore } from "../store/modalStore";
import { PromptEditDialog } from "../components/PromptEditDialog";
import { collectGroups, collectTags } from "../utils/promptView";

export function Editor() {
    const { template } = useNoteTemplate();
    const { library, updateItem } = usePromptLibrary();
    const {
        note,
        setFreeText,
        setMeta,
        toggleSelection,
        setSelection,
        moveSelection,
        cleanDeletedSelections
    } = useNoteDraft();
    const { confirmDialog } = useModalStore();

    // Cleanup dangling selections on mount or library/template change
    useEffect(() => {
        for (const field of template.fields) {
            if (field.type === "prompt-list" && !field.isHidden) {
                const validIds = library.sections[field.id]?.items.map(i => i.id) || [];
                cleanDeletedSelections(field.id, validIds);
            }
        }
    }, [template, library, cleanDeletedSelections]);

    const [picker, setPicker] = useState<null | { id: string; label: string }>(null);
    const [editing, setEditing] = useState<null | { sectionId: string; itemId: string }>(null);
    const [showPreview, setShowPreview] = useState(false);

    const { mode, durationMinutes, nextSessionISO, nextSessionMode } = note.meta;

    const sessionModes = library.sections.sessionMode?.items || [];
    const sessionDurations = library.sections.sessionDuration?.items || [];

    // Resolve note data shape based on dynamic fields
    const noteData: NoteData = useMemo(() => {
        const fieldsData = template.fields
            .filter(field => !field.isHidden)
            .map(field => {
                if (field.type === "prompt-list") {
                    const ids = note.selections[field.id] || [];
                    const labels = resolveSelectedLabels(field.id, ids, library);
                    return { id: field.id, label: field.label, content: labels };
                } else {
                    const text = note.freeText[field.id] || "";
                    return { id: field.id, label: field.label, content: text };
                }
            });

        return {
            mode,
            durationMinutes,
            nextSessionISO,
            nextSessionMode,
            fields: fieldsData
        };
    }, [template, note, library, mode, durationMinutes, nextSessionISO, nextSessionMode]);

    async function handleCopy() {
        try {
            await copyNoteToClipboard(noteData);
            toast.success("Copied to clipboard (rich format) – paste into Word.");
        } catch (e) {
            console.error(e);
            toast.error("Could not copy automatically. Open the preview and copy manually.");
            setShowPreview(true);
        }
    }

    const handlePrint = () => {
        window.print();
    };

    const handleClearAll = async () => {
        const confirmed = await confirmDialog({
            title: "Clear Entire Form",
            message: "WARNING: This will permanently delete your entire drafted session note. Are you completely sure you want to clear the form?",
            danger: true,
            confirmText: "Clear Form"
        });
        if (confirmed) {
            const defaultMode = sessionModes[0]?.label || "virtual";
            const defaultDuration = Number(sessionDurations[0]?.label) || 60;

            setMeta({
                mode: defaultMode,
                durationMinutes: defaultDuration,
                nextSessionISO: "",
                nextSessionMode: defaultMode
            });

            // Clear all fields based on template
            for (const field of template.fields) {
                if (field.type === "freetext") {
                    const empty = createEmptyNoteDraft().freeText;
                    // Provide the default string if it exists in the empty draft, else empty string
                    setFreeText(field.id, empty[field.id as keyof typeof empty] || "");
                } else if (field.type === "prompt-list") {
                    setSelection(field.id, []);
                }
            }
        }
    };

    function renderChips(sectionId: string, label: string) {
        const ids = note.selections[sectionId] || [];
        if (ids.length === 0) {
            return <div className="text-light-4 mt-2 font-normal text-sm italic">Click this box or its heading to select {label.toLowerCase()}...</div>;
        }

        return (
            <div className="flex flex-col gap-2 mt-3 w-full font-normal">
                {ids.map((id, index) => {
                    const resolvedLabel = resolveSelectedLabels(sectionId, [id], library)[0] || `[Unknown: ${id}]`;
                    return (
                        <div key={id} className="group relative flex items-center justify-between rounded-xl bg-dark-4 border border-border-subtle px-4 py-3 w-full transition-all hover:bg-dark-3 hover:border-white/10 shadow-sm">
                            <span className="flex-1 pr-4 text-sm font-medium text-light-2">{resolvedLabel}</span>
                            <div className="flex items-center gap-1 pl-3 border-l border-border-subtle opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity">
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveSelection(sectionId, index, "up"); }}
                                    className="p-2 pointer-coarse:p-3 hover:text-light-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer" title="Move up" aria-label={`Move "${resolvedLabel}" up`}
                                ><ArrowUp className="w-4 h-4" aria-hidden="true" /></button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveSelection(sectionId, index, "down"); }}
                                    className="p-2 pointer-coarse:p-3 hover:text-light-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer" title="Move down" aria-label={`Move "${resolvedLabel}" down`}
                                ><ArrowDown className="w-4 h-4" aria-hidden="true" /></button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setEditing({ sectionId, itemId: id }); }}
                                    className="p-2 pointer-coarse:p-3 hover:text-light-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer" title="Edit prompt" aria-label={`Edit "${resolvedLabel}"`}
                                ><Edit3 className="w-4 h-4" aria-hidden="true" /></button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); toggleSelection(sectionId, id); }}
                                    className="p-2 pointer-coarse:p-3 hover:text-red-400 hover:bg-red-500/20 rounded-lg text-red-500 transition-colors cursor-pointer ml-1" title="Remove from note" aria-label={`Remove "${resolvedLabel}" from note`}
                                ><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-3xl pb-24 text-left mx-auto">
            <header className="mb-8 flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-light-1 mb-2">Session Notes</h1>
                    <p className="text-light-4 font-medium">Draft your session note. Changes are saved locally.</p>
                </div>
                <div className="flex items-center gap-2 print:hidden backdrop-blur-md bg-dark-3/80 rounded-2xl p-1.5 border border-border-subtle shadow-lg">
                    <button
                        onClick={handleCopy}
                        className="rounded-xl flex items-center gap-2 bg-accent-solid px-4 py-2 text-sm font-medium text-white hover:bg-accent-solid-hover transition-colors focus:ring-2 focus:ring-accent-blue focus:outline-none"
                    >
                        <Copy className="w-4 h-4" /> Copy
                    </button>
                    <button
                        onClick={() => setShowPreview((v) => !v)}
                        className="rounded-xl flex items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-dark-3 transition-colors text-light-3"
                        title="Toggle copyable preview"
                    >
                        {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                        onClick={handlePrint}
                        className="rounded-xl flex items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-dark-3 transition-colors text-light-3"
                        title="Print to PDF"
                    >
                        <Printer className="w-4 h-4" />
                    </button>
                </div>
            </header>

            <div className="print:hidden space-y-6">
                <section className="rounded-2xl border border-white/5 glass p-5 shadow-sm transition-all duration-300 hover:border-white/20">
                    <InlineSessionLine
                        mode={mode}
                        duration={durationMinutes}
                        modeOptions={sessionModes}
                        durationOptions={sessionDurations}
                        onModeChange={(m) => setMeta({ mode: m })}
                        onDurationChange={(d) => setMeta({ durationMinutes: d })}
                    />
                </section>

                {/* Dynamic Fields Mapping */}
                {template.fields.filter(f => !f.isHidden).map(field => {
                    if (field.type === "freetext") {
                        const val = note.freeText[field.id] || "";
                        return (
                            <section key={field.id} className="rounded-2xl border border-white/5 glass overflow-hidden shadow-sm transition-all duration-300 focus-within:border-accent-purple focus-within:ring-1 focus-within:ring-accent-purple focus-within:shadow-[var(--shadow-glow-purple)]">
                                <div className="px-5 py-3 border-b border-white/5 bg-white/5 flex items-center justify-between">
                                    <span className="text-sm font-medium text-light-1">{field.label}</span>
                                </div>
                                <textarea
                                    value={val}
                                    onChange={(e) => setFreeText(field.id, e.target.value)}
                                    aria-label={field.label}
                                    className="w-full bg-transparent p-5 text-sm outline-none resize-y min-h-[120px] text-light-2 placeholder:text-light-4"
                                    placeholder={`Type the ${field.label.toLowerCase()}…`}
                                />
                            </section>
                        );
                    } else if (field.type === "prompt-list") {
                        const selectedCount = (note.selections[field.id] || []).length;
                        return (
                            <section
                                key={field.id}
                                className="rounded-2xl border border-white/5 glass shadow-sm transition-all duration-300 hover:border-white/20 hover:bg-white/5 cursor-pointer overflow-hidden group active:scale-[0.99]"
                                onClick={() => setPicker({ id: field.id, label: field.label })}
                            >
                                <button
                                    type="button"
                                    aria-haspopup="dialog"
                                    onClick={() => setPicker({ id: field.id, label: field.label })}
                                    className="w-full px-5 py-3 border-b border-white/5 bg-white/5 flex items-center justify-between text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-purple"
                                >
                                    <span className="text-sm font-medium text-light-1 group-hover:text-accent-purple transition-colors">{field.label}</span>
                                    <span className="text-xs font-medium bg-dark-4 text-light-4 px-2 py-0.5 rounded-full">{selectedCount} selected</span>
                                </button>
                                <div className="p-5">
                                    {renderChips(field.id, field.label)}
                                </div>
                            </section>
                        );
                    }
                    return null;
                })}

                <section className="rounded-2xl border border-white/5 glass overflow-hidden shadow-sm transition-all duration-300 focus-within:border-accent-purple focus-within:ring-1 focus-within:ring-accent-purple focus-within:shadow-[var(--shadow-glow-purple)] flex flex-col sm:flex-row sm:items-center justify-between p-5 gap-4">
                    <span className="text-sm font-medium text-light-1">Next session</span>
                    <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <input
                            type="date"
                            value={nextSessionISO || ""}
                            onChange={(e) => setMeta({ nextSessionISO: e.target.value })}
                            className="rounded-xl border border-white/10 bg-black/20 hover:bg-black/40 px-4 py-2 text-base font-medium text-light-1 outline-none cursor-pointer focus:border-accent-purple focus:ring-1 focus:ring-accent-purple transition-colors shadow-sm w-full sm:w-auto min-h-[44px] backdrop-blur-md [color-scheme:dark]"
                        />
                        <select
                            value={nextSessionMode || ""}
                            onChange={(e) => setMeta({ nextSessionMode: e.target.value })}
                            className="rounded-xl border border-white/10 bg-black/20 hover:bg-black/40 px-4 py-2 text-base font-medium text-light-1 outline-none cursor-pointer focus:border-accent-purple focus:ring-1 focus:ring-accent-purple transition-colors shadow-sm w-full sm:w-auto min-h-[44px] backdrop-blur-md [color-scheme:dark]"
                            aria-label="Next session mode"
                        >
                            {sessionModes.map(opt => (
                                <option key={opt.id} value={opt.label} className="bg-dark-3 text-light-1">{opt.label}</option>
                            ))}
                        </select>
                    </div>
                </section>

                <div className="pt-8 flex justify-center border-t border-dark-3/50 mt-12">
                    <button
                        onClick={handleClearAll}
                        className="rounded-xl flex items-center justify-center gap-2 bg-red-500/10 border border-red-500/20 px-6 py-3 text-sm font-medium text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors focus:ring-2 focus:ring-red-500 focus:outline-none"
                    >
                        <Trash2 className="w-4 h-4" /> Clear Entire Form
                    </button>
                </div>

                {showPreview && (
                    <div className="rounded-2xl bg-white p-6 shadow-xl text-left border border-white/10 animate-in fade-in slide-in-from-top-4 duration-300">
                        <div className="text-black prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: buildNoteHTML(noteData) }} />
                        <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
                            <div className="text-xs text-gray-500 font-medium tracking-wide uppercase">
                                Preview Mode
                            </div>
                            <div className="text-xs text-gray-400">
                                Tip: Press Ctrl/⌘+A to select all, then copy.
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <PrintableNote data={noteData} />

            {editing && (() => {
                const items = library.sections[editing.sectionId]?.items ?? [];
                const item = items.find((i) => i.id === editing.itemId);
                if (!item) return null;
                return (
                    <PromptEditDialog
                        item={item}
                        groups={collectGroups(items).filter((g) => g !== "Other")}
                        subgroups={Array.from(new Set(items.map((i) => i.subgroup).filter((x): x is string => !!x))).sort()}
                        allTags={collectTags(items)}
                        onSave={(patch) => { updateItem(editing.sectionId, editing.itemId, patch); setEditing(null); }}
                        onClose={() => setEditing(null)}
                    />
                );
            })()}

            {picker && (
                <FullScreenPicker
                    title={`Pick ${picker.label}`}
                    section={picker.id}
                    selected={note.selections[picker.id] || []}
                    onClose={() => setPicker(null)}
                    onSave={(ids) => {
                        setSelection(picker.id, ids);
                        setPicker(null);
                    }}
                />
            )}
        </div>
    );
}
