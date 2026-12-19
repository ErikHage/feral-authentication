// Reads a SessionCard as a person sees it. Its fields are read with
// detailsOf and detailOf, from details.js

// The session's card in `wrapper`, by the session's id, which names it
export const cardFor = (wrapper, sessionId) => wrapper.find(`[role="region"][aria-label="Session ${sessionId}"]`);

export const titleOf = card => card.find('.v-card-title').text();

// The device the session was signed in on, or undefined when the card has no subtitle
export const subtitleOf = card => {
    const subtitle = card.find('.v-card-subtitle');
    return subtitle.exists() ? subtitle.text() : undefined;
};
