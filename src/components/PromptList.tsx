import { useState, useMemo, useEffect } from "react";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    rectSortingStrategy,
    useSortable
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { usePromptLibrary } from "../hooks/usePromptLibrary";
import type { PromptSectionKey, PromptItem } from "../dataDictionary";
import { cn } from "../utils/cn";
import { Search, Plus, X, Check } from "lucide-react";
import { useModalStore } from "../store/modalStore";
import { PromptEditDialog } from "./PromptEditDialog";
import {
    EMPTY_FILTERS, SORT_LABELS, collectGroups, collectTags, filterItems, groupItems, hasActiveFilters, sortItems,
} from "../utils/promptView";
import type { PromptFilters, SortMode, SourceFilter } from "../utils/promptView";

function SortablePickerItem({
    opt, active, toggle, moveItem, section, handleEditStart, handleDelete, reorderDisabled, hideControls
}: {
    opt: PromptItem;
    active: boolean;
    toggle: (id: string) => void;
    moveItem: (s: PromptSectionKey, id: string, dir: "up" | "down", wg?: boolean) => void;
    section: PromptSectionKey;
    handleEditStart: (opt: PromptItem) => void;
    handleDelete: (id: string) => void;
    reorderDisabled: boolean;
    hideControls?: boolean;
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: opt.id, disabled: reorderDisabled });

    const short = opt.label.length > 40 ? `${opt.label.slice(0, 40)}…` : opt.label;

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 10 : 1,
    };

    return (
        <li ref={setNodeRef} style={style} className={cn("relative group text-left transition-shadow duration-300", isDragging && "shadow-xl rounded-2xl")}>
            <div className={cn(
                "w-full flex items-stretch justify-between rounded-2xl border transition-all overflow-hidden text-left",
                active
                    ? "border-accent-blue bg-accent-blue/10 text-light-1"
                    : "border-border-subtle bg-dark-4 hover:bg-dark-3 hover:border-dark-3 text-light-2",
            )}>
                {!reorderDisabled && (
                    <div
                        {...attributes}
                        {...listeners}
                        className="flex items-center pl-3 pr-1 cursor-grab active:cursor-grabbing text-dark-4 hover:text-light-4 transition-colors"
                        title="Drag to reorder"
                        aria-label={`Reorder "${short}"`}
                    >
                        <span aria-hidden="true">⋮⋮</span>
                    </div>
                )}
                <button
                    type="button"
                    onClick={() => toggle(opt.id)}
                    aria-pressed={active}
                    className={cn(
                        "flex-1 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-blue",
                        reorderDisabled ? "px-4" : "pr-4 pl-1"
                    )}
                >
                    <div className="flex items-start gap-2">
                        {active && (
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-solid text-white" aria-hidden="true">
                                <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                        )}
                        <div className="text-sm font-medium">{opt.label}</div>
                    </div>
                    {opt.description && (
                        <div className="mt-0.5 text-xs opacity-70">{opt.description}</div>
                    )}
                    {opt.tags && opt.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                            {opt.tags.map((t) => (
                                <span key={t} className="rounded-full bg-dark-2/70 border border-dark-4 px-2 py-0.5 text-[10px] text-light-4">{t}</span>
                            ))}
                        </div>
                    )}
                </button>
                {!hideControls && (
                    <div className="flex items-center space-x-1 pr-3 pl-2 border-l border-border-subtle bg-dark-3/50 backdrop-blur-sm">
                        {!reorderDisabled && (
                            <>
                                <button onClick={(e) => { e.stopPropagation(); moveItem(section, opt.id, "up", true); }} className="p-1 hover:bg-white/10 hover:text-light-1 rounded flex items-center justify-center w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 transition-colors" title="Move up" aria-label={`Move "${short}" up`}><span aria-hidden="true">↑</span></button>
                                <button onClick={(e) => { e.stopPropagation(); moveItem(section, opt.id, "down", true); }} className="p-1 hover:bg-white/10 hover:text-light-1 rounded flex items-center justify-center w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 transition-colors" title="Move down" aria-label={`Move "${short}" down`}><span aria-hidden="true">↓</span></button>
                            </>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); handleEditStart(opt); }} className="p-1 hover:bg-white/10 hover:text-light-1 rounded flex items-center justify-center w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 transition-colors" title="Edit prompt, group and tags" aria-label={`Edit "${short}"`}><span aria-hidden="true">✎</span></button>
                        {opt.isCustom && (
                            <button onClick={(e) => { e.stopPropagation(); handleDelete(opt.id); }} className="p-1 hover:bg-red-500/20 text-red-400 hover:text-red-500 rounded flex items-center justify-center w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 transition-colors" title="Delete" aria-label={`Delete "${short}"`}><span aria-hidden="true">✕</span></button>
                        )}
                    </div>
                )}
            </div>
        </li>
    );
}

type PromptListProps = {
    section: PromptSectionKey;
    selected: string[];
    onChange?: (selectedIds: string[]) => void;
    hideControls?: boolean;
};

export function PromptList({ section, selected, onChange, hideControls }: PromptListProps) {
    const { getItems, addItem, updateItem, deleteItem, moveItem, reorderGroupItems } = usePromptLibrary();
    const { confirmDialog } = useModalStore();
    const allOptions = getItems(section);

    const [local, setLocal] = useState<string[]>(selected);
    const [filters, setFilters] = useState<PromptFilters>(EMPTY_FILTERS);
    const [sort, setSort] = useState<SortMode>("manual");
    const [editingItem, setEditingItem] = useState<PromptItem | null>(null);
    const query = filters.query;
    const setQuery = (q: string) => setFilters((f) => ({ ...f, query: q }));

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        setLocal(prev => {
            const validIds = new Set(allOptions.map(o => o.id));
            const next = prev.filter(id => validIds.has(id));
            if (next.length !== prev.length) {
                if (onChange) {
                    onChange(next);
                }
                return next;
            }
            return prev;
        });
    }, [allOptions, onChange]);

    useEffect(() => {
        // Sync external changes only if they differ
        setLocal(prev => {
            if (selected.length !== prev.length || !selected.every((v, i) => v === prev[i])) {
                return selected;
            }
            return prev;
        });
    }, [selected]);

    const groupOptions = useMemo(() => collectGroups(allOptions), [allOptions]);
    const subgroupOptions = useMemo(
        () => Array.from(new Set(allOptions.map((o) => o.subgroup).filter((x): x is string => !!x))).sort(),
        [allOptions]
    );
    const tagOptions = useMemo(() => collectTags(allOptions), [allOptions]);

    const filtered = useMemo(
        () => sortItems(filterItems(allOptions, filters), sort),
        [allOptions, filters, sort]
    );

    const byGroup = useMemo(() => groupItems(filtered), [filtered]);

    const isSelected = (id: string) => local.includes(id);

    const toggle = (id: string) => {
        setLocal((prev) => {
            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
            if (onChange) onChange(next);
            return next;
        });
    };

    function handleAddFromQuery() {
        const label = query.trim();
        if (!label) return;

        let group: string | undefined = undefined;
        const uniqueGroups = new Set(filtered.map((o) => o.group ?? "Other"));
        if (filters.group && filters.group !== "Other") {
            group = filters.group;
        } else if (uniqueGroups.size === 1) {
            const first = filtered[0];
            group = first?.group;
        }

        const newId = addItem(section, label, group);
        setQuery("");

        setLocal((prev) => {
            const next = [...prev, newId];
            if (onChange) onChange(next);
            return next;
        });
    }

    async function handleDelete(id: string) {
        const confirmed = await confirmDialog({
            title: "Delete Custom Prompt",
            message: "Are you sure you want to delete this custom prompt? This action cannot be undone.",
            danger: true,
            confirmText: "Delete"
        });
        if (confirmed) {
            deleteItem(section, id);
            setLocal(prev => {
                const next = prev.filter(x => x !== id);
                if (onChange) onChange(next);
                return next;
            });
        }
    }

    function handleEditStart(opt: PromptItem) {
        setEditingItem(opt);
    }

    function handleDragEnd(event: DragEndEvent, groupItems: PromptItem[]) {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const groupIds = groupItems.map(i => i.id);
            const oldIndex = groupIds.indexOf(active.id as string);
            const newIndex = groupIds.indexOf(over.id as string);

            const newOrderIds = arrayMove(groupIds, oldIndex, newIndex);
            reorderGroupItems(section, newOrderIds);
        }
    }

    const isFiltering = hasActiveFilters(filters);
    // Drag/arrow reordering only makes sense on the full, manually ordered list.
    const reorderDisabled = isFiltering || sort !== "manual";
    const isSearchActive = query.trim().length > 0;

    return (
        <div className="flex flex-col h-full w-full">
            {/* Search Bar Segment */}
            <div className="px-1 pb-4 space-y-3">
                <div className="relative group flex items-center">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-dark-4 group-focus-within:text-accent-blue transition-colors">
                        <Search className="h-4 w-4" />
                    </div>
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                handleAddFromQuery();
                            }
                        }}
                        placeholder="Search limits, add missing prompts..."
                        className="w-full rounded-2xl border border-border-subtle bg-dark-4 pl-10 pr-4 py-2.5 text-sm text-light-1 outline-none placeholder:text-light-4 focus:border-accent-blue/50 focus:ring-1 focus:ring-accent-blue/50 transition-all shadow-sm"
                    />
                    {isSearchActive && (
                        <button
                            onClick={handleAddFromQuery}
                            disabled={!query.trim()}
                            className="absolute inset-y-1.5 right-1.5 rounded-xl bg-accent-solid text-white px-3 py-1 text-xs font-medium hover:bg-accent-solid-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-white flex items-center gap-1"
                            title="Add as new option"
                        >
                            <Plus className="w-3 h-3" /> Add String
                        </button>
                    )}
                </div>

                {/* Filter & sort toolbar */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                        aria-label="Filter by group"
                        value={filters.group}
                        onChange={(e) => setFilters((f) => ({ ...f, group: e.target.value }))}
                        className="rounded-xl border border-border-subtle bg-dark-4 px-3 py-1.5 text-light-2 outline-none focus:border-accent-blue/50"
                    >
                        <option value="">All groups</option>
                        {groupOptions.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {tagOptions.length > 0 && (
                        <select
                            aria-label="Filter by tag"
                            value={filters.tag}
                            onChange={(e) => setFilters((f) => ({ ...f, tag: e.target.value }))}
                            className="rounded-xl border border-border-subtle bg-dark-4 px-3 py-1.5 text-light-2 outline-none focus:border-accent-blue/50"
                        >
                            <option value="">All tags</option>
                            {tagOptions.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                    )}
                    <select
                        aria-label="Filter by source"
                        value={filters.source}
                        onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value as SourceFilter }))}
                        className="rounded-xl border border-border-subtle bg-dark-4 px-3 py-1.5 text-light-2 outline-none focus:border-accent-blue/50"
                    >
                        <option value="all">Default and custom</option>
                        <option value="custom">Custom only</option>
                        <option value="default">Default only</option>
                    </select>
                    <select
                        aria-label="Sort prompts"
                        value={sort}
                        onChange={(e) => setSort(e.target.value as SortMode)}
                        className="rounded-xl border border-border-subtle bg-dark-4 px-3 py-1.5 text-light-2 outline-none focus:border-accent-blue/50 sm:ml-auto"
                    >
                        {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
                            <option key={m} value={m}>Sort: {SORT_LABELS[m]}</option>
                        ))}
                    </select>
                    {(isFiltering || sort !== "manual") && (
                        <button
                            type="button"
                            onClick={() => { setFilters(EMPTY_FILTERS); setSort("manual"); }}
                            className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-light-4 hover:text-light-1 transition-colors"
                        >
                            <X className="w-3 h-3" /> Reset
                        </button>
                    )}
                    <span role="status" aria-live="polite" className="text-light-4">{filtered.length} of {allOptions.length}</span>
                </div>
                {reorderDisabled && !hideControls && (
                    <p className="text-xs text-light-4">Reordering is off while a filter or sort is applied. Press Reset to reorder.</p>
                )}
            </div>

            {/* List Segment */}
            <div className="flex-1 w-full space-y-8 text-left h-full">
                {byGroup.map(({ group, subgroups }) => {
                    const groupIds = subgroups.flatMap((sg) => sg.items.map((i) => i.id));
                    const everySelected = groupIds.every((id) => local.includes(id));
                    return (
                        <div key={group} className="text-left">
                            <div className="mb-2.5 flex items-center justify-between text-left px-1">
                                <h3 className="text-xs font-semibold text-light-4 uppercase tracking-wider">{group}</h3>
                                <button
                                    onClick={() => {
                                        setLocal((prev) => {
                                            const next = everySelected
                                                ? prev.filter((x) => !groupIds.includes(x))
                                                : [...new Set([...prev, ...groupIds])];
                                            if (onChange) onChange(next);
                                            return next;
                                        });
                                    }}
                                    className="text-xs text-dark-4 hover:text-accent-blue hover:underline transition-colors"
                                >
                                    {everySelected ? "Deselect Group" : "Select Group"}
                                </button>
                            </div>

                            <div className="space-y-4">
                                {subgroups.map(({ subgroup, items }) => (
                                    <div key={subgroup || "__none"}>
                                        {subgroup && (
                                            <h4 className="mb-2 px-1 text-[11px] font-medium text-light-4/80 border-l-2 border-accent-blue/40 pl-2">
                                                {subgroup}
                                            </h4>
                                        )}
                                        <DndContext
                                            sensors={sensors}
                                            collisionDetection={closestCenter}
                                            onDragEnd={(e) => handleDragEnd(e, items)}
                                        >
                                            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-left">
                                                <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
                                                    {items.map((opt) => (
                                                        <SortablePickerItem
                                                            key={opt.id}
                                                            opt={opt}
                                                            active={isSelected(opt.id)}
                                                            toggle={toggle}
                                                            moveItem={moveItem}
                                                            section={section}
                                                            handleEditStart={handleEditStart}
                                                            handleDelete={handleDelete}
                                                            reorderDisabled={reorderDisabled}
                                                            hideControls={hideControls}
                                                        />
                                                    ))}
                                                </SortableContext>
                                            </ul>
                                        </DndContext>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
                {filtered.length === 0 && (
                    <div className="text-center py-10 px-4 text-light-4 rounded-2xl border border-dashed border-dark-4">
                        <p>No prompts found.</p>
                        {isSearchActive && (
                            <p className="mt-1">Press <kbd className="bg-dark-3 px-1.5 py-0.5 rounded text-[10px] text-light-4">Enter</kbd> to add "{query}" to the library.</p>
                        )}
                    </div>
                )}
            </div>

            {editingItem && (
                <PromptEditDialog
                    item={editingItem}
                    groups={groupOptions.filter((g) => g !== "Other")}
                    subgroups={subgroupOptions}
                    allTags={tagOptions}
                    onSave={(patch) => {
                        updateItem(section, editingItem.id, patch);
                        setEditingItem(null);
                    }}
                    onClose={() => setEditingItem(null)}
                />
            )}
        </div >
    );
}
