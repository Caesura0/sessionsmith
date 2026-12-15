import { useRef } from 'react';
import { useModalStore } from '../store/modalStore';
import type { ConfirmOptions } from '../store/modalStore';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { AlertTriangle, Info } from 'lucide-react';
import { cn } from '../utils/cn';

export function GlobalConfirmModal() {
    const { isOpen, options } = useModalStore();
    if (!isOpen || !options) return null;
    return <ConfirmDialog options={options} />;
}

function ConfirmDialog({ options }: { options: ConfirmOptions }) {
    const { closeDialog } = useModalStore();
    const dialogRef = useRef<HTMLDivElement>(null);
    useDialogA11y(dialogRef, () => closeDialog(false));

    const {
        title,
        message,
        confirmText = "Confirm",
        cancelText = "Cancel",
        danger = false
    } = options;

    return (
        <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => closeDialog(false)}
        >
            <div
                ref={dialogRef}
                role={danger ? "alertdialog" : "dialog"}
                aria-modal="true"
                aria-labelledby="confirm-dialog-title"
                aria-describedby="confirm-dialog-message"
                className="bg-dark-2 border border-white/10 rounded-2xl shadow-2xl p-6 w-[90%] max-w-md animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start gap-4">
                    <div className={cn(
                        "p-3 rounded-full shrink-0",
                        danger ? "bg-red-500/10 text-red-400" : "bg-accent-blue/10 text-accent-blue"
                    )}>
                        {danger ? <AlertTriangle className="w-6 h-6" aria-hidden="true" /> : <Info className="w-6 h-6" aria-hidden="true" />}
                    </div>
                    <div className="flex-1 mt-1">
                        <h2 id="confirm-dialog-title" className="text-lg font-bold text-light-1 mb-2">{title}</h2>
                        <p id="confirm-dialog-message" className="text-light-3 text-sm leading-relaxed mb-6 whitespace-pre-wrap">{message}</p>
                        
                        <div className="flex items-center justify-end gap-3">
                            <button
                                onClick={() => closeDialog(false)}
                                className="px-4 py-2 rounded-xl text-sm font-medium text-light-3 hover:text-light-1 hover:bg-white/5 transition-colors focus:outline-none focus:ring-2 focus:ring-white/20"
                            >
                                {cancelText}
                            </button>
                            <button
                                onClick={() => closeDialog(true)}
                                className={cn(
                                    "px-4 py-2 rounded-xl text-sm font-medium text-white transition-colors focus:outline-none focus:ring-2",
                                    danger 
                                        ? "bg-red-600 hover:bg-red-700 focus:ring-red-500" 
                                        : "bg-accent-solid hover:bg-accent-solid-hover focus:ring-accent-blue"
                                )}
                            >
                                {confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
