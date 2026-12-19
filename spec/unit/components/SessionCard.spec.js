import { mountWithPlugins } from '../../helpers/mount';
import { buttonLabelled } from '../../helpers/fields';
import { cardFor, subtitleOf, titleOf } from '../../helpers/session-cards';
import { detailsOf } from '../../helpers/details';
import SessionCard from '@/components/SessionCard.vue';

const signIn = {
    startedAt: '2026-10-01T09:00:00.000Z',
    idleExpiresAt: '2026-10-29T09:00:00.000Z',
    expiresAt: '2026-10-31T09:00:00.000Z',
    device: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
};
const signedIn = {
    sessionId: 'session-2', applicationId: 'app-2', roles: ['harvest/user', 'harvest/admin'],
    expiration: '2026-10-19T14:00:00Z', signIn,
};
const loggedIn = { sessionId: 'session-3', applicationId: 'app-1', roles: ['feral/admin'], expiration: '2026-10-19T14:00:00Z' };

// A logo unless `logo` is given, even as undefined
function mountCard(options = {}) {
    const { session = signedIn, current = false } = options;
    const logo = 'logo' in options ? options.logo : '/assets-test/ai-owl.jpg';
    return mountWithPlugins(SessionCard, {
        props: { session, applicationName: 'Harvest', logo, current, endLabel: 'End' },
    });
}

// In New York, the suite's time zone
describe('SessionCard', () => {
    it('is titled by its application, under the device it was signed in on', () => {
        const wrapper = mountCard();

        expect(titleOf(wrapper)).toBe('Harvest');
        expect(subtitleOf(wrapper)).toBe('Firefox on Android');
    });

    it("says a sign-in's device is unknown when it can't be named", () => {
        const wrapper = mountCard({ session: { ...signedIn, signIn: { ...signIn, device: null } } });

        expect(subtitleOf(wrapper)).toBe('Unknown device');
    });

    // The title names the application, so the logo is decoration, with no alt to read out
    it("shows its application's logo at the top right, as decoration", () => {
        const wrapper = mountCard();

        const avatar = wrapper.findComponent({ name: 'FrAvatar' });
        expect(avatar.props()).toMatchObject({ image: '/assets-test/ai-owl.jpg', square: true, size: 56 });
        expect(avatar.props('alt') ?? '').toBe('');
        expect(wrapper.find('.v-card-item__append').findComponent({ name: 'FrAvatar' }).exists()).toBe(true);
    });

    it('shows no logo when it is given none', () => {
        const wrapper = mountCard({ logo: undefined });

        expect(wrapper.findComponent({ name: 'FrAvatar' }).exists()).toBe(false);
    });

    // A session made by logging in was never tied to a device
    it('names no device for a session with no sign-in', () => {
        const wrapper = mountCard({ session: loggedIn });

        expect(subtitleOf(wrapper)).toBeUndefined();
    });

    it("shows a sign-in's roles and times, each under its label", () => {
        const wrapper = mountCard();

        expect(detailsOf(wrapper)).toEqual([
            ['Authorization', ['harvest/user', 'harvest/admin']],
            ['Signed in', 'Oct 1, 2026, 5:00 AM'],
            ['Ends if unused', 'Oct 29, 2026, 5:00 AM'],
            ['Ends', 'Oct 31, 2026, 5:00 AM'],
        ]);
    });

    // A sign-in renews its session every 15 minutes: the session's expiration would mislead
    it("shows a session with no sign-in by its own expiration", () => {
        const wrapper = mountCard({ session: loggedIn });

        expect(detailsOf(wrapper)).toEqual([
            ['Authorization', ['feral/admin']],
            ['Expiration', 'Oct 19, 2026, 10:00 AM'],
        ]);
    });

    // A chip saying so would read as a role
    it('says there are no roles as text, not as a chip', () => {
        const wrapper = mountCard({ session: { ...loggedIn, roles: [] } });

        expect(detailsOf(wrapper)[0]).toEqual(['Authorization', 'No roles']);
        expect(wrapper.findAll('.fr-chip')).toHaveLength(0);
    });

    it('shows nothing that can be typed into', () => {
        const wrapper = mountCard();

        expect(wrapper.findAll('input, textarea')).toHaveLength(0);
    });

    it('keeps the session id off the screen, naming the card with it and holding it for debugging', () => {
        const wrapper = mountCard();

        expect(wrapper.text()).not.toContain('session-2');
        expect(cardFor(wrapper, 'session-2').exists()).toBe(true);
        expect(wrapper.attributes('data-session-id')).toBe('session-2');
    });

    it('marks the current session, and lets it not be ended', () => {
        const wrapper = mountCard({ current: true });

        const chip = wrapper.findComponent({ name: 'FrChip' });
        expect(chip.text()).toBe('This session');
        expect(chip.props('color')).toBe('primary');
        expect(buttonLabelled(wrapper, 'End').attributes('disabled')).toBeDefined();
    });

    it('marks no other session, and lets it be ended', async () => {
        const wrapper = mountCard();

        expect(wrapper.text()).not.toContain('This session');
        await buttonLabelled(wrapper, 'End').trigger('click');
        expect(wrapper.emitted('end')).toEqual([['session-2']]);
    });

    // Two cards on one page must not share a label's id
    it('gives its labels ids no other card on the page has', () => {
        const wrapper = mountWithPlugins({
            components: { SessionCard },
            data: () => ({ signedIn, loggedIn }),
            template: `<div>
              <SessionCard :session="signedIn" application-name="Harvest" :current="false" end-label="End"/>
              <SessionCard :session="loggedIn" application-name="Portal" :current="false" end-label="End"/>
            </div>`,
        });

        const ids = wrapper.findAll('label').map(label => label.attributes('id'));
        expect(ids).toHaveLength(6);
        expect(new Set(ids).size).toBe(ids.length);
    });
});
