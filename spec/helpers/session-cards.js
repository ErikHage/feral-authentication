// Reads a SessionCard as a person sees it. Each field is a group named by
// its label, so a field is found the way a screen reader finds it

// The session's card in `wrapper`, by the session's id, which names it
export const cardFor = (wrapper, sessionId) => wrapper.find(`[role="region"][aria-label="Session ${sessionId}"]`);

export const titleOf = card => card.find('.v-card-title').text();

// The device the session was signed in on, or undefined when the card has no subtitle
export const subtitleOf = card => {
    const subtitle = card.find('.v-card-subtitle');
    return subtitle.exists() ? subtitle.text() : undefined;
};

// Each field as [label, value]: a field of chips gives the chips' text, in order
export const fieldsOf = card => card.findAll('[role="group"][aria-labelledby]').map(group => {
    const label = card.find(`[id="${group.attributes('aria-labelledby')}"]`).text();
    const chips = group.findAll('.fr-chip');
    return [label, chips.length > 0 ? chips.map(chip => chip.text()) : group.text()];
});

// The value of the field labelled `label`
export const fieldOf = (card, label) => {
    const found = fieldsOf(card).find(([each]) => each === label);
    if (!found) {
        throw new Error(`no field labelled "${label}" in the card`);
    }
    return found[1];
};
