import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../../helpers/mount';
import { buttonLabelled } from '../../../helpers/fields';
import { cardFor, subtitleOf, titleOf } from '../../../helpers/session-cards';
import { detailsOf } from '../../../helpers/details';
import UserSessions from '@/views/admin/UserSessions.vue';
import { useApplicationsStore, useAuthenticationStore, useSessionsStore, useUsersStore } from '@/store';

const signIn = {
    startedAt: '2026-10-01T09:00:00.000Z',
    idleExpiresAt: '2026-10-29T09:00:00.000Z',
    expiresAt: '2026-10-31T09:00:00.000Z',
    device: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};
const inHarvest = { sessionId: 'session-2', applicationId: 'app-2', roles: ['harvest/user'], expiration: '2026-10-19T14:00:00Z', signIn };
const inPortal = { sessionId: 'session-3', applicationId: 'app-1', roles: [], expiration: '2026-10-19T14:00:00Z' };

const bob = { userId: 'user-2', username: 'bob' };
const feral = { applicationId: 'app-1', applicationName: 'Feral' };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', mascotAssetPath: '/ai-owl.jpg' };

// What the page hands each card, by session: its application's name and logo
const logosOf = wrapper => wrapper.findAllComponents({ name: 'SessionCard' })
    .map(card => [card.props('session').sessionId, card.props('applicationName'), card.props('logo')]);

async function mountPage({ session = {}, users = [bob], actorSessionId = 'session-1', applications = [feral, harvest] } = {}) {
    const pinia = createTestingPinia({
        initialState: {
            session: { userSessions: [inHarvest, inPortal], ...session },
            user: { users },
            application: { applications },
        },
    });
    useAuthenticationStore(pinia).actor = { userId: 'user-1', sessionId: actorSessionId };

    const wrapper = mountWithPlugins(UserSessions, {
        global: { plugins: [pinia], mocks: { $route: { params: { userId: 'user-2' } } } },
    });
    await flushPromises();

    return {
        wrapper,
        sessionsStore: useSessionsStore(pinia),
        usersStore: useUsersStore(pinia),
        applicationsStore: useApplicationsStore(pinia),
    };
}


describe('UserSessions', () => {
    it("loads the user's sessions, the users and the applications", async () => {
        const { sessionsStore, usersStore, applicationsStore } = await mountPage();

        expect(sessionsStore.fetchSessionsOfUser).toHaveBeenCalledWith('user-2');
        expect(usersStore.fetchUsers).toHaveBeenCalledTimes(1);
        expect(applicationsStore.fetchApplications).toHaveBeenCalledTimes(1);
    });

    it('is titled by the username', async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.find('h1').text()).toBe('Sessions of bob');
    });

    it("is titled by the user's id until the users load", async () => {
        const { wrapper } = await mountPage({ users: [] });

        expect(wrapper.find('h1').text()).toBe('Sessions of user-2');
    });

    it('shows a sign-in with its device, and a login session with its expiration', async () => {
        const { wrapper } = await mountPage();

        const harvestCard = cardFor(wrapper, 'session-2');
        const portalCard = cardFor(wrapper, 'session-3');
        expect([titleOf(harvestCard), subtitleOf(harvestCard)]).toEqual(['Harvest', 'Chrome on Windows']);
        // In New York, the suite's time zone
        expect(detailsOf(harvestCard)).toEqual([
            ['Authorization', ['harvest/user']],
            ['Signed in', 'Oct 1, 2026, 5:00 AM'],
            ['Ends if unused', 'Oct 29, 2026, 5:00 AM'],
            ['Ends', 'Oct 31, 2026, 5:00 AM'],
        ]);
        expect([titleOf(portalCard), subtitleOf(portalCard)]).toEqual(['Feral', undefined]);
        expect(detailsOf(portalCard)).toEqual([['Authorization', 'No roles'], ['Expiration', 'Oct 19, 2026, 10:00 AM']]);
    });

    it("gives each session its application's mascot, or the default one", async () => {
        const { wrapper } = await mountPage();

        expect(logosOf(wrapper)).toEqual([
            ['session-2', 'Harvest', '/assets-test/ai-owl.jpg'],
            ['session-3', 'Feral', '/assets-test/default-mascot.jpg'],
        ]);
    });

    // A mascot would claim the page knows which application it is
    it('gives no logo to a session whose application the applications don\'t list', async () => {
        const { wrapper } = await mountPage({ applications: [harvest] });

        expect(logosOf(wrapper)).toEqual([
            ['session-2', 'Harvest', '/assets-test/ai-owl.jpg'],
            ['session-3', 'app-1', undefined],
        ]);
    });

    it('ends a session through the admin route, then reloads', async () => {
        const { wrapper, sessionsStore } = await mountPage();

        await buttonLabelled(cardFor(wrapper, 'session-2'), 'End').trigger('click');
        await flushPromises();

        expect(sessionsStore.endSessionOfUser).toHaveBeenCalledWith('session-2');
        expect(sessionsStore.fetchSessionsOfUser).toHaveBeenCalledTimes(2);
    });

    // An admin looking at their own sessions
    it("won't end the session the admin is using", async () => {
        const { wrapper } = await mountPage({ actorSessionId: 'session-3' });

        expect(buttonLabelled(cardFor(wrapper, 'session-3'), 'End').attributes('disabled')).toBeDefined();
        expect(buttonLabelled(cardFor(wrapper, 'session-2'), 'End').attributes('disabled')).toBeUndefined();
    });

    it('reloads when Refresh is pressed', async () => {
        const { wrapper, sessionsStore } = await mountPage();

        await buttonLabelled(wrapper, 'Refresh').trigger('click');

        expect(sessionsStore.fetchSessionsOfUser).toHaveBeenCalledTimes(2);
    });

    it('says so when the user has no sessions', async () => {
        const { wrapper } = await mountPage({ session: { userSessions: [] } });

        expect(wrapper.text()).toContain('No sessions');
    });

    it("shows why the sessions couldn't be loaded, and not that there are none", async () => {
        const { wrapper } = await mountPage({
            session: { userSessions: [], userSessionsLoadError: "Couldn't load the user's sessions: it wasn't found" },
        });

        expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain("Couldn't load the user's sessions: it wasn't found");
        expect(wrapper.text()).not.toContain('No sessions');
    });

    it('is named UserSessions', () => {
        expect(UserSessions.name).toBe('UserSessions');
    });
});
