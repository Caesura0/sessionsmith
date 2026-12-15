import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogA11y } from "../hooks/useDialogA11y";

type Props = {
    title: string;
    label: string;
    initialValue?: string;
    confirmText?: string;
    /** Return an error message to keep the dialog open, or nothing to accept. */
    validate?: (value: string) => string | undefined;
    onSubmit: (value: string) => void;
    onClose: () => void;
};

/** Small modal asking for one line of text. Accessible replacement for window.prompt. */
export function TextPromptDialog({ title, label, initialValue = "", confirmText = "Save", validate, onSubmit, onClose }: Props) {
    const [value, setValue] = useState(initialValue);
    const [error, setError] = useState<string>();
    const dialogRef = useRef<HTMLFormElement>(null);
    const uid = useId();
    useDialogA11y(dialogRef, onClose);

    function submit(e: React.FormEvent) {
        e.preventDefault();
        const trimmed = value.trim();
        if (!trimmed) {
            setError("Please enter a name.");
            return;
        }
        const problem = validate?.(trimmed);
        if (problem) {
            setError(problem);
            return;
        }
        onSubmit(trimmed);
    }

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
            <form
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={`${uid}-title`}
                onSubmit={submit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-white/10 bg-dark-2 p-6 shadow-2xl space-y-4 text-left"
            >
                <h2 id={`${uid}-title`} className="text-lg font-semibold text-light-1">{title}</h2>
                <div className="space-y-1">
                    <label htmlFor={`${uid}-input`} className="text-xs font-medium text-light-4">{label}</label>
                    <input
                        id={`${uid}-input`}
                        autoFocus
                        value={value}
                        onChange={(e) => { setValue(e.target.value); setError(undefined); }}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${uid}-error` : undefined}
                        className="w-full rounded-xl border border-border-subtle bg-dark-3 px-3 py-2 text-sm text-light-1 outline-none placeholder:text-light-4 focus:border-accent-blue/60 focus:ring-1 focus:ring-accent-blue/50"
                    />
                    {error && <p id={`${uid}-error`} role="alert" className="text-xs text-red-400">{error}</p>}
                </div>
                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={onClose} className="rounded-xl bg-dark-4 px-4 py-2 text-sm text-light-3 hover:bg-dark-5 transition-colors">
                        Cancel
                    </button>
                    <button type="submit" className="rounded-xl bg-accent-solid px-5 py-2 text-sm font-semibold text-white hover:bg-accent-solid-hover transition-colors">
                        {confirmText}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
}
