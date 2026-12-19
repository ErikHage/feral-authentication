import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled } from '../../../helpers/fields';
import { cardFor, subtitleOf, titleOf } from '../../../helpers/session-cards';
import { detailOf } from '../../../helpers/details';
import ActiveSessions from '@/views/dashboard/ActiveSessions.vue';
import { useApplicationsStore, useAuthenticationStore, useSessionsStore } from '@/store';

const current = { sessionId: 'session-1', applicationId: 'app-1', roles: ['feral/admin'], expiration: '2026-10-19T13:00:00Z' };
const remote = { sessionId: 'session-2', applicationId: 'app-2', roles: ['harvest/user'], expiration: '2026-10-19T14:00:00Z' };

// The user's own applications, which name their sessions'
const feral = { applicationId: 'app-1', applicationName: 'Feral' };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', mascotAssetPath: '/ai-owl.jpg' };

// What the page hands each card, by session: its application's name and logo
const logosOf = wrapper => wrapper.findAllComponents({ name: 'SessionCard' })
    .map(card => [card.props('session').sessionId, card.props('applicationName'), card.props('logo')]);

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
        expect(wrapper.findAll('[role="region"]').map(card => card.attributes('aria-label')))
            .toEqual(['Session session-1', 'Session session-2']);
    });

    it("loads the user's applications once, to name the sessions'", async () => {
        const { wrapper, applicationsStore } = await mountSessions();

        await buttonLabelled(wrapper, 'Refresh').trigger('click');
        await flushPromises();

        expect(applicationsStore.fetchApplicationsForCurrentUser).toHaveBeenCalledTimes(1);
    });

    // The card's own spec covers each field; these check what the page hands it
    it("shows each session's application, roles and expiration", async () => {
        const { wrapper } = await mountSessions();

        const card = cardFor(wrapper, 'session-2');
        expect(titleOf(card)).toBe('Harvest');
        expect(detailOf(card, 'Authorization')).toEqual(['harvest/user']);
        // 14:00 UTC, in New York, the suite's time zone
        expect(detailOf(card, 'Expiration')).toBe('Oct 19, 2026, 10:00 AM');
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
        expect(subtitleOf(card)).toBe('Firefox on Android');
        expect(detailOf(card, 'Signed in')).toBe('Oct 1, 2026, 5:00 AM');
        expect(() => detailOf(card, 'Expiration')).toThrow();
    });

    it("gives each session its application's mascot, or the default one", async () => {
        const { wrapper } = await mountSessions();

        expect(logosOf(wrapper)).toEqual([
            ['session-1', 'Feral', '/assets-test/default-mascot.jpg'],
            ['session-2', 'Harvest', '/assets-test/ai-owl.jpg'],
        ]);
    });

    // A mascot would claim the page knows which application it is
    it("gives no logo to a session whose application isn't one of the user's", async () => {
        const { wrapper } = await mountSessions({ userAllowedApplications: [harvest] });

        expect(logosOf(wrapper)).toEqual([
            ['session-1', 'app-1', undefined],
            ['session-2', 'Harvest', '/assets-test/ai-owl.jpg'],
        ]);
    });

    it("shows the application's id when it isn't one of the user's", async () => {
        const { wrapper } = await mountSessions({ userAllowedApplications: [feral] });

        expect(titleOf(cardFor(wrapper, 'session-1'))).toBe('Feral');
        expect(titleOf(cardFor(wrapper, 'session-2'))).toBe('app-2');
    });

    it('marks the session the user is using, and no other', async () => {
        const { wrapper } = await mountSessions();

        expect(cardFor(wrapper, 'session-1').text()).toContain('This session');
        expect(cardFor(wrapper, 'session-2').text()).not.toContain('This session');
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
