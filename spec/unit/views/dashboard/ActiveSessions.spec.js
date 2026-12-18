import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled } from '../../../helpers/fields';
import ActiveSessions from '@/views/dashboard/ActiveSessions.vue';
import { useApplicationsStore, useAuthenticationStore, useSessionsStore } from '@/store';

const current = { sessionId: 'session-1', applicationId: 'app-1', roles: 'feral/admin', expiration: '2026-10-19T13:00:00Z' };
const remote = { sessionId: 'session-2', applicationId: 'app-2', roles: 'harvest/user', expiration: '2026-10-19T14:00:00Z' };

// The user's own applications, which name their sessions'
const feral = { applicationId: 'app-1', applicationName: 'Feral' };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest' };

async function mountSessions({ state = {}, userAllowedApplications = [feral, harvest] } = {}) {
    const pinia = createTestingPinia({
        initialState: {
            session: { sessions: [current, remote], ...state },
            application: { userAllowedApplications },
        },
    });
    useAuthenticationStore(pinia).actor = { userId: 'user-1', sessionId: 'session-1' };
    const sessionsStore = useSessionsStore(pinia);

    const wrapper = mountWithPlugins(ActiveSessions, { global: { plugins: [pinia] } });
    await flushPromises();

    return { wrapper, sessionsStore, applicationsStore: useApplicationsStore(pinia) };
}

const cardFor = (wrapper, sessionId) => wrapper.find(`[role="region"][aria-label="Session ${sessionId}"]`);
const valuesIn = card => card.findAll('input').map(input => input.element.value);

describe('ActiveSessions', () => {
    it('loads the sessions', async () => {
        const { sessionsStore } = await mountSessions();

        expect(sessionsStore.fetchUserSessions).toHaveBeenCalledTimes(1);
        // The service knows whose sessions from the token
        expect(sessionsStore.fetchUserSessions).toHaveBeenCalledWith();
    });

    it('shows a card per session', async () => {
        const { wrapper } = await mountSessions();

        expect(wrapper.find('h1').text()).toBe('Active Sessions');
        expect(wrapper.findAllComponents({ name: 'FrCard' }).map(card => card.props('title'))).toEqual(['session-1', 'session-2']);
    });

    it("loads the user's applications once, to name the sessions'", async () => {
        const { wrapper, applicationsStore } = await mountSessions();

        await buttonLabelled(wrapper, 'Refresh').trigger('click');
        await flushPromises();

        expect(applicationsStore.fetchApplicationsForCurrentUser).toHaveBeenCalledTimes(1);
    });

    it("shows each session's application, roles and expiration", async () => {
        const { wrapper } = await mountSessions();

        // 14:00 UTC, in New York, the suite's time zone
        expect(valuesIn(cardFor(wrapper, 'session-2'))).toEqual(['Harvest', 'harvest/user', 'Oct 19, 2026, 10:00 AM']);
    });

    // Read-only, not disabled: the values can be selected and copied, and are read at full contrast
    it("shows each session's details read-only", async () => {
        const { wrapper } = await mountSessions();

        const inputs = cardFor(wrapper, 'session-2').findAll('input');
        expect(inputs.map(input => input.attributes('readonly'))).toEqual(['', '', '']);
        expect(inputs.map(input => input.attributes('disabled'))).toEqual([undefined, undefined, undefined]);
    });

    // A sign-in lasts days, renewing its session every 15 minutes: the session's expiration would mislead
    it("shows a client's sign-in, with its device, in place of the session's expiration", async () => {
        const signIn = {
            startedAt: '2026-10-01T09:00:00.000Z',
            idleExpiresAt: '2026-10-29T09:00:00.000Z',
            expiresAt: '2026-10-31T09:00:00.000Z',
            device: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
        };
        const { wrapper } = await mountSessions({ state: { sessions: [current, { ...remote, signIn }] } });

        const card = cardFor(wrapper, 'session-2');
        expect(card.findAll('label').map(label => label.text())).toEqual(
            ['Application', 'Authorization', 'Device', 'Signed in', 'Ends if unused', 'Ends']);
        expect(valuesIn(card)).toEqual(['Harvest', 'harvest/user', 'Firefox on Android',
            'Oct 1, 2026, 5:00 AM', 'Oct 29, 2026, 5:00 AM', 'Oct 31, 2026, 5:00 AM']);
    });

    it("shows the application's id when it isn't one of the user's", async () => {
        const { wrapper } = await mountSessions({ userAllowedApplications: [feral] });

        expect(valuesIn(cardFor(wrapper, 'session-1'))[0]).toBe('Feral');
        expect(valuesIn(cardFor(wrapper, 'session-2'))[0]).toBe('app-2');
    });

    it('marks the current session with a star', async () => {
        const { wrapper } = await mountSessions();

        const currentCard = cardFor(wrapper, 'session-1');
        const remoteCard = cardFor(wrapper, 'session-2');
        expect(currentCard.text()).toContain('current session');
        expect(currentCard.find('.mdi-star').exists()).toBe(true);
        expect(remoteCard.text()).toContain('remote session');
        expect(remoteCard.find('.mdi-star').exists()).toBe(false);
    });

    it('colours the star primary', async () => {
        const { wrapper } = await mountSessions();

        expect(cardFor(wrapper, 'session-1').find('.mdi-star').classes()).toContain('text-primary');
    });

    it('lets only other sessions be revoked', async () => {
        const { wrapper } = await mountSessions();

        expect(buttonLabelled(cardFor(wrapper, 'session-1'), 'Revoke').attributes('disabled')).toBeDefined();
        expect(buttonLabelled(cardFor(wrapper, 'session-2'), 'Revoke').attributes('disabled')).toBeUndefined();
    });

    it('revokes a session, then reloads', async () => {
        const { wrapper, sessionsStore } = await mountSessions();

        await buttonLabelled(cardFor(wrapper, 'session-2'), 'Revoke').trigger('click');
        await flushPromises();

        expect(sessionsStore.deleteSessionById).toHaveBeenCalledWith('session-2');
        expect(sessionsStore.fetchUserSessions).toHaveBeenCalledTimes(2);
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, sessionsStore } = await mountSessions();

        await buttonLabelled(wrapper, 'Refresh').trigger('click');

        expect(sessionsStore.fetchUserSessions).toHaveBeenCalledTimes(2);
    });

    it("shows why the sessions couldn't be loaded", async () => {
        const { wrapper } = await mountSessions({
            state: { sessionsLoadError: "Couldn't load your sessions: you don't have permission" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load your sessions: you don't have permission");
    });

    it('is named ActiveSessions', () => {
        expect(ActiveSessions.name).toBe('ActiveSessions');
    });
});
