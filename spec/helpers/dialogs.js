import { DOMWrapper } from '@vue/test-utils';

// Vuetify renders a dialog into document.body, outside the wrapper, so a
// page with dialogs must be mounted with `attachTo: document.body`

// A dialog's name, from the element its aria-labelledby points at
function titleOf(dialog) {
    const id = dialog.getAttribute('aria-labelledby');
    return id ? document.getElementById(id)?.textContent.trim() : undefined;
}

// A closed dialog stays in the page. FrDialog marks only the open ones,
// with a class its README lists for tests
function openDialogs() {
    return [...document.querySelectorAll('[role="dialog"].fr-dialog--open')];
}

// The open dialog whose title is `title`, or undefined
export function findDialog(title) {
    const dialog = openDialogs().find(element => titleOf(element) === title);
    return dialog && new DOMWrapper(dialog);
}

// The open dialog whose title is `title`
export function dialogTitled(title) {
    const dialog = findDialog(title);

    if (!dialog) {
        const open = openDialogs().map(titleOf);
        throw new Error(`no open dialog titled "${title}" (open: ${JSON.stringify(open)})`);
    }
    return dialog;
}
