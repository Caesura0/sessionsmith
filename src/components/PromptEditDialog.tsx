import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PromptItem } from "../dataDictionary";
import type { LibraryItemPatch } from "../store/store";
import { formatTags, parseTags } from "../utils/promptTags";
import { useDialogA11y } from "../hooks/useDialogA11y";

type Props = {
    item: PromptItem;
    groups: string[];
    subgroups: string[];
    allTags: string[];
    onSave: (patch: LibraryItemPatch) => void;
    onClose: () => void;
};

const inputClass =
    "w-full rounded-xl border border-border-subtle bg-dark-3 px-3 py-2 text-sm text-light-1 outline-none placeholder:text-light-4 focus:border-accent-blue/60 focus:ring-1 focus:ring-accent-blue/50";

/** Modal editor for one prompt: text, header, subheader, tags and description. */
export function PromptEditDialog({ item, groups, subgroups, allTags, onSave, onClose }: Props) {
    const [label, setLabel] = useState(item.label);
    const [group, setGroup] = useState(item.group ?? "");
    const [subgroup, setSubgroup] = useState(item.subgroup ?? "");
    const [tags, setTags] = useState(formatTags(item.tags));
    const [description, setDescription] = useState(item.description ?? "");

    const dialogRef = useRef<HTMLDivElement>(null);
    useDialogA11y(dialogRef, onClose);

    const canSave = label.trim().length > 0;

    function save() {
        if (!canSave) return;
        onSave({ label, group, subgroup, tags: parseTags(tags), description });
    }

    return createPortal(
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={onClose}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-prompt-title"
                className="w-full max-w-lg rounded-2xl border border-white/10 bg-dark-2 p-6 shadow-2xl space-y-4 text-left"
                onClick={(e) => e.stopPropagation()}
            >
                <h2 id="edit-prompt-title" className="text-lg font-semibold text-light-1">Edit prompt</h2>

                <label className="block space-y-1">
                    <span className="text-xs font-medium text-light-4">Text</span>
                    <textarea autoFocus rows={3} value={label} onChange={(e) => setLabel(e.target.value)} className={inputClass} />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-light-4">Group (header)</span>
                        <input list="prompt-groups" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="e.g. CBT" className={inputClass} />
                    </label>
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-light-4">Subgroup (sub-header)</span>
                        <input list="prompt-subgroups" value={subgroup} onChange={(e) => setSubgroup(e.target.value)} placeholder="Optional" className={inputClass} />
                    </label>
                </div>
                <datalist id="prompt-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
                <datalist id="prompt-subgroups">{subgroups.map((g) => <option key={g} value={g} />)}</datalist>

                <label className="block space-y-1">
                    <span className="text-xs font-medium text-light-4">Tags (comma separated)</span>
                    <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="anxiety, exposure, adult" className={inputClass} />
                </label>
                {allTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {allTags.slice(0, 24).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setTags(formatTags(parseTags(`${tags}, ${t}`)))}
                                className="rounded-full border border-dark-4 px-2 py-0.5 text-xs text-light-4 hover:border-accent-blue hover:text-accent-blue transition-colors"
                            >
                                + {t}
                            </button>
                        ))}
                    </div>
                )}

                <label className="block space-y-1">
                    <span className="text-xs font-medium text-light-4">Description</span>
                    <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional note shown under the prompt" className={inputClass} />
                </label>

                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="rounded-xl bg-dark-4 px-4 py-2 text-sm text-light-3 hover:bg-dark-5 transition-colors">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={save}
                        disabled={!canSave}
                        className="rounded-xl bg-accent-solid px-5 py-2 text-sm font-semibold text-white hover:bg-accent-solid-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
