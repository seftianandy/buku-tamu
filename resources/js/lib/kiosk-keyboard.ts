import { onBeforeUnmount, onMounted, watch } from 'vue';
import type { Ref } from 'vue';

/** Events that count as a visitor using the kiosk. */
const ACTIVITY_EVENTS = [
    'keydown',
    'pointerdown',
    'touchstart',
    'wheel',
] as const;

type FormField =
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLTextAreaElement
    | HTMLButtonElement;

/**
 * Calls `onIdle` once nobody has touched the kiosk for `seconds`, while
 * `enabled` is true. Any activity restarts the countdown.
 */
export function useIdleTimer(
    seconds: () => number,
    enabled: Ref<boolean>,
    onIdle: () => void,
): void {
    let timer: number | undefined;

    function stop(): void {
        window.clearTimeout(timer);
        timer = undefined;
    }

    function restart(): void {
        stop();

        if (enabled.value) {
            timer = window.setTimeout(onIdle, seconds() * 1_000);
        }
    }

    watch(enabled, restart);

    onMounted(() => {
        ACTIVITY_EVENTS.forEach((event) =>
            window.addEventListener(event, restart, { passive: true }),
        );
        restart();
    });

    onBeforeUnmount(() => {
        stop();
        ACTIVITY_EVENTS.forEach((event) =>
            window.removeEventListener(event, restart),
        );
    });
}

/** Focusable, enabled controls of a form, in document order. */
export function formFields(form: HTMLFormElement): FormField[] {
    return Array.from(
        form.querySelectorAll<FormField>('input, select, textarea, button'),
    ).filter(
        (field) =>
            !field.disabled &&
            field.type !== 'hidden' &&
            !(field instanceof HTMLButtonElement && field.type !== 'submit'),
    );
}

/** Focuses the first empty field (or the first field) of a form. */
export function focusFirstField(form: HTMLFormElement | null): void {
    if (!form) {
        return;
    }

    const fields = formFields(form);
    const target =
        fields.find(
            (field) =>
                !(field instanceof HTMLButtonElement) &&
                (field instanceof HTMLInputElement && field.type === 'checkbox'
                    ? !field.checked
                    : field.value === ''),
        ) ?? fields[0];

    target?.focus();
}

/**
 * Moves focus from `current` to the next control. Returns false when
 * `current` is the last control, so the caller can submit instead.
 */
export function focusNextField(
    form: HTMLFormElement,
    current: Element,
): boolean {
    const fields = formFields(form);
    const index = fields.indexOf(current as FormField);
    const next = index === -1 ? undefined : fields[index + 1];

    if (!next) {
        return false;
    }

    next.focus();

    if (next instanceof HTMLInputElement && next.type !== 'checkbox') {
        next.select();
    }

    return true;
}

/**
 * Keyboard-only form flow: Enter validates the current field and moves to
 * the next one; Enter on the last field or the submit button submits.
 * Shift+Enter keeps its newline in textareas; Enter on a checkbox ticks it.
 */
export function handleFormEnter(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing) {
        return;
    }

    const form = event.currentTarget;
    const field = event.target;

    if (!(form instanceof HTMLFormElement) || !(field instanceof Element)) {
        return;
    }

    if (field instanceof HTMLTextAreaElement && event.shiftKey) {
        return;
    }

    event.preventDefault();

    if (field instanceof HTMLButtonElement) {
        if (field.type === 'submit') {
            form.requestSubmit(field);
        } else {
            field.click();
        }

        return;
    }

    if (field instanceof HTMLInputElement && field.type === 'checkbox') {
        if (!field.checked) {
            field.click();
        }
    } else if (
        (field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement ||
            field instanceof HTMLTextAreaElement) &&
        !field.reportValidity()
    ) {
        return;
    }

    if (!focusNextField(form, field)) {
        form.requestSubmit();
    }
}
