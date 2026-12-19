import { DOMWrapper, flushPromises } from '@vue/test-utils';

// A label's own text, without the required mark that is hidden from screen readers
function labelText(label) {
    const copy = label.element.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove());
    return copy.textContent.trim();
}

// Whether `label` names a value shown as text, a group its id labels, rather than a field
function labelsAValue(label) {
    const id = label.attributes('id');
    return id !== undefined && label.element.parentElement.querySelector(`[role="group"][aria-labelledby="${id}"]`) !== null;
}

// The labels of fields, leaving out those of values shown as text, which details.js reads
const fieldLabelsIn = wrapper => wrapper.findAll('label').filter(label => !labelsAValue(label));

// The field labelled `label`: the label above it, the field, and any message under it
export function fieldLabelled(wrapper, label) {
    const found = fieldLabelsIn(wrapper).find(element => labelText(element) === label);

    if (!found) {
        throw new Error(`no field labelled "${label}"`);
    }
    return new DOMWrapper(found.element.parentElement);
}

// Every field's label, in order, without the required marks
export function fieldLabels(wrapper) {
    return fieldLabelsIn(wrapper).map(labelText);
}

// The input the label `label` names
export function inputLabelled(wrapper, label) {
    const field = fieldLabelled(wrapper, label);
    const id = field.find('label').attributes('for');

    return field.find(`[id="${id}"]`);
}

export function buttonLabelled(wrapper, label) {
    const button = wrapper.findAll('button, a').find(btn => btn.text() === label);

    if (!button) {
        throw new Error(`no button labelled "${label}"`);
    }
    return button;
}

// Types `value` into the field labelled `label`, in the order a browser runs the listeners.
// Vuetify updates its model from a listener on the <input>, while a listener on the field
// hears the event bubble up. A real keystroke runs a microtask checkpoint between the two,
// so Vue has re-rendered by the time the field's listener runs. setValue() dispatches from
// script, which runs both in one go, so that listener would still see the old value
export async function typeInto(wrapper, label, value) {
    const input = inputLabelled(wrapper, label);

    input.element.value = value;
    input.element.dispatchEvent(new Event('input'));
    await flushPromises();
    fieldLabelled(wrapper, label).element.dispatchEvent(new Event('input'));
    await flushPromises();
}
