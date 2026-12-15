import { useEffect, useRef } from "react";
import type { RefObject } from "react";

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Makes a modal behave like a dialog for keyboard and screen-reader users:
 * moves focus inside on open (unless something inside already has it),
 * keeps Tab/Shift+Tab within the container, calls `onClose` on Escape, and
 * returns focus to the previously focused element when it closes.
 */
export function useDialogA11y(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!active) return;
        const container = ref.current;
        if (!container) return;

        const previouslyFocused = document.activeElement as HTMLElement | null;
        if (!container.contains(document.activeElement)) {
            const first = container.querySelector<HTMLElement>(FOCUSABLE);
            (first ?? container).focus();
        }

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onCloseRef.current();
                return;
            }
            if (e.key !== "Tab") return;
            const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
                (el) => el.offsetParent !== null || el === document.activeElement
            );
            if (items.length === 0) {
                e.preventDefault();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            const current = document.activeElement;
            if (e.shiftKey && (current === first || !container.contains(current))) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (current === last || !container.contains(current))) {
                e.preventDefault();
                first.focus();
            }
        };

        container.addEventListener("keydown", onKeyDown);
        return () => {
            container.removeEventListener("keydown", onKeyDown);
            if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
        };
    }, [active, ref]);
}
