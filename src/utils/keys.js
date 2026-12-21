/**
 * The keys an application may be put on: those no other application signs
 * with or was rotated off, since the service refuses a key another
 * application holds. `applicationId` is the one being put on a key, or
 * undefined for a new one: its own keys stay offered.
 */
export function keysFreeFor(keys, applications, applicationId) {
    const held = new Set(applications
        .filter(application => application.applicationId !== applicationId)
        .flatMap(application => [application.keyPairId, application.previousKeyPairId]));
    return keys.filter(key => !held.has(key.keyId));
}
