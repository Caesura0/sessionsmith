import { useState } from "react";
import { useNoteTemplate } from "../hooks/useNoteTemplate";
import type { TemplateField, TemplateFieldType } from "../dataDictionary";
import { Plus, GripVertical, Trash2, Edit3, AlignLeft, ListTodo, Eye, EyeOff } from "lucide-react";
import { useModalStore } from "../store/modalStore";
import { TextPromptDialog } from "../components/TextPromptDialog";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
    useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "../utils/cn";

function SortableFieldItem({
    field,
    onEdit,
    onRemove,
    onToggleVisibility
}: {
    field: TemplateField;
    onEdit: (id: string, newLabel: string) => void;
    onRemove: (id: string) => void;
    onToggleVisibility: (id: string) => void;
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: field.id });
    const { confirmDialog } = useModalStore();
    const [renaming, setRenaming] = useState(false);

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };

    const isFreeText = field.type === "freetext";
    const Icon = isFreeText ? AlignLeft : ListTodo;

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={cn(
                "flex items-center justify-between p-3 mb-2 rounded-xl border transition-colors",
                field.isHidden ? "bg-dark-2/50 border-dark-4 opacity-60" : "bg-dark-3",
                isDragging ? "opacity-50 border-accent-blue z-10 relative" : "hover:border-dark-5"
            )}
        >
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    className="p-1 pointer-coarse:p-2 cursor-grab active:cursor-grabbing text-light-4 hover:text-light-3 transition-colors"
                    {...attributes}
                    {...listeners}
                    aria-label={`Reorder section ${field.label}`}
                    title="Drag to reorder"
                >
                    <GripVertical className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="p-2 rounded-lg bg-dark-4 flex items-center justify-center">
                    {field.isHidden ? (
                        <EyeOff className="w-4 h-4 text-light-4" />
                    ) : (
                        <Icon className={cn("w-4 h-4", isFreeText ? "text-blue-400" : "text-green-400")} />
                    )}
                </div>
                <div className="flex flex-col">
                    <div className={cn("text-base font-bold tracking-tight", field.isHidden ? "text-light-4 line-through decoration-dark-4" : "text-light-1")}>
                        {field.label}
                        {field.isHidden && <span className="ml-2 px-2 py-0.5 rounded-md bg-red-500/10 border border-red-500/20 text-[10px] text-red-400 font-medium uppercase tracking-wider no-underline align-middle">Hidden</span>}
                    </div>
                    <div className={cn(
                        "mt-1 w-fit px-2 py-0.5 rounded-md border text-[10px] font-medium uppercase tracking-widest",
                        isFreeText ? "bg-blue-500/10 border-blue-500/20 text-blue-400" : "bg-green-500/10 border-green-500/20 text-green-400"
                    )}>
                        {field.type === 'freetext' ? 'Free Text Box' : 'Prompt Library List'}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-1 opacity-80">
                <button
                    type="button"
                    onClick={() => onToggleVisibility(field.id)}
                    aria-label={`${field.isHidden ? "Show" : "Hide"} section ${field.label}`}
                    className="p-1.5 pointer-coarse:p-3 hover:text-light-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                    title={field.isHidden ? "Show Section" : "Hide Section"}
                >
                    {field.isHidden ? <Eye className="w-4 h-4" aria-hidden="true" /> : <EyeOff className="w-4 h-4" aria-hidden="true" />}
                </button>
                <button
                    type="button"
                    aria-label={`Rename section ${field.label}`}
                    onClick={() => setRenaming(true)}
                    className="p-1.5 pointer-coarse:p-3 hover:text-light-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                    title="Rename"
                >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                </button>
                {/* Prevent deletion of core default fields */}
                {!['clientUpdate', 'themes', 'plan', 'interventions', 'observations'].includes(field.id) && (
                    <button
                        type="button"
                        aria-label={`Remove section ${field.label}`}
                        onClick={async () => {
                            const confirmed = await confirmDialog({
                                title: "Remove Section",
                                message: `Are you sure you want to remove "${field.label}"? Your notes will no longer show this section.`,
                                danger: true,
                                confirmText: "Remove Section"
                            });
                            if (confirmed) {
                                onRemove(field.id);
                            }
                        }}
                        className="p-1.5 pointer-coarse:p-3 hover:text-red-400 hover:bg-red-500/20 rounded-lg text-red-500 transition-colors cursor-pointer"
                        title="Remove Section"
                    >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                )}
            </div>

            {renaming && (
                <TextPromptDialog
                    title="Rename section"
                    label="Section name"
                    initialValue={field.label}
                    onSubmit={(name) => { onEdit(field.id, name); setRenaming(false); }}
                    onClose={() => setRenaming(false)}
                />
            )}
        </div>
    );
}

export function TemplateEditor() {
    const templateManager = useNoteTemplate();
    const { template, addField, updateFieldLabel, removeField, reorderFields, toggleFieldVisibility } = templateManager;
    const [isAdding, setIsAdding] = useState(false);
    const [newLabel, setNewLabel] = useState("");
    const [newType, setNewType] = useState<TemplateFieldType>("freetext");

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const oldIndex = template.fields.findIndex(f => f.id === active.id);
            const newIndex = template.fields.findIndex(f => f.id === over.id);
            const newFields = arrayMove(template.fields, oldIndex, newIndex);
            reorderFields(newFields.map(f => f.id));
        }
    }

    function handleAdd() {
        if (!newLabel.trim()) return;
        addField(newLabel.trim(), newType);
        setNewLabel("");
        setIsAdding(false);
    }

    return (
        <div className="space-y-6 max-w-3xl">
            <section className="rounded-2xl border border-dark-3 bg-dark-2 overflow-hidden shadow-lg p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h2 className="text-lg font-semibold text-light-1">Active Sections</h2>
                        <p className="text-sm text-light-4 mt-1">Drag to reorder. Changes apply immediately to new and existing notes.</p>
                    </div>
                    <button
                        onClick={() => setIsAdding(true)}
                        className="rounded-xl bg-accent-solid text-white px-4 py-2 text-sm font-medium hover:bg-accent-solid-hover transition-colors focus:ring-2 focus:ring-accent-blue focus:outline-none flex items-center gap-2"
                        disabled={isAdding}
                    >
                        <Plus className="w-4 h-4" /> Add Section
                    </button>
                </div>

                {isAdding && (
                    <div className="mb-6 p-4 rounded-xl border border-accent-blue/40 bg-accent-blue/5 animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex flex-col sm:flex-row gap-4">
                            <input
                                autoFocus
                                type="text"
                                placeholder="Section Name (e.g. 'Goals', 'Homework')"
                                className="flex-1 rounded-xl bg-dark-3 border border-dark-4 px-4 py-2.5 text-sm text-light-1 placeholder:text-light-4 focus:outline-none focus:border-accent-blue focus:ring-1 focus:ring-accent-blue"
                                value={newLabel}
                                onChange={(e) => setNewLabel(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleAdd();
                                    if (e.key === 'Escape') setIsAdding(false);
                                }}
                            />
                            <select
                                value={newType}
                                onChange={(e) => setNewType(e.target.value as TemplateFieldType)}
                                className="rounded-xl bg-dark-3 border border-dark-4 px-4 py-2.5 text-sm text-light-1 focus:outline-none focus:border-accent-blue focus:ring-1 focus:ring-accent-blue cursor-pointer"
                            >
                                <option value="freetext">Free Text Box</option>
                                <option value="prompt-list">Prompt Library List</option>
                            </select>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleAdd}
                                    className="rounded-xl bg-accent-solid text-white px-4 py-2.5 text-sm font-medium hover:bg-accent-solid-hover transition-colors"
                                >
                                    Save
                                </button>
                                <button
                                    onClick={() => setIsAdding(false)}
                                    className="rounded-xl bg-dark-4 text-light-3 px-4 py-2.5 text-sm font-medium hover:bg-dark-5 hover:text-light-1 transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext
                        items={template.fields.map(f => f.id)}
                        strategy={verticalListSortingStrategy}
                    >
                        <div className="flex flex-col">
                            {template.fields.map(field => (
                                <SortableFieldItem
                                    key={field.id}
                                    field={field}
                                    onEdit={updateFieldLabel}
                                    onRemove={removeField}
                                    onToggleVisibility={toggleFieldVisibility}
                                />
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>
            </section>
        </div>
    );
}
