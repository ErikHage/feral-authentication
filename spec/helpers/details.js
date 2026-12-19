// Reads the values a page shows under their labels, as DetailValue shows
// them, the way a person sees them. Each value is a group named by its
// label, so it is found the way a screen reader finds it

const groupsIn = wrapper => wrapper.findAll('[role="group"][aria-labelledby]');

const labelOf = (wrapper, group) => wrapper.find(`[id="${group.attributes('aria-labelledby')}"]`).text();

// A value's own text, without the chips that mark it
function textOf(group) {
    const copy = group.element.cloneNode(true);
    copy.querySelectorAll('.fr-chip').forEach(chip => chip.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
}

// Each value as [label, value]: a value of only chips gives the chips' text, in order
export const detailsOf = wrapper => groupsIn(wrapper).map(group => {
    const chips = group.findAll('.fr-chip').map(chip => chip.text());
    const text = textOf(group);
    return [labelOf(wrapper, group), chips.length > 0 && text === '' ? chips : text];
});

// The group that holds the value labelled `label`
export function groupOf(wrapper, label) {
    const found = groupsIn(wrapper).find(group => labelOf(wrapper, group) === label);
    if (!found) {
        throw new Error(`no value labelled "${label}"`);
    }
    return found;
}

// The value labelled `label`, as detailsOf gives it
export const detailOf = (wrapper, label) => {
    const found = detailsOf(wrapper).find(([each]) => each === label);
    if (!found) {
        throw new Error(`no value labelled "${label}"`);
    }
    return found[1];
};

// The chips that mark the value labelled `label`, such as Expired, in order
export const chipsOf = (wrapper, label) => groupOf(wrapper, label).findAll('.fr-chip').map(chip => chip.text());
