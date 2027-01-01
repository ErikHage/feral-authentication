import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../helpers/mount';
import { buttonLabelled, fieldLabelled, fieldLabels, inputLabelled, typeInto } from '../../helpers/fields';
import { linkRouter } from '../../helpers/routers';
import { lastMessage, messages } from '../../helpers/notifications';
import ChangePasswordPage from '@/views/ChangePasswordPage.vue';
import { useAuthenticationStore, useUsersStore } from '@/store';

const FIELDS = ['Current Password', 'New Password', 'Confirm New Password'];

// The page, as the guard leaves it for a user who must choose a new password,
// on the way to `redirect`, or to nowhere when it is null
async function mountPage(redirect = '/admin/users?status=active') {
    const pinia = createTestingPinia({
        initialState: { authentication: { token: 'a-token', isAuthenticated: true, mustChangePassword: true } },
    });
    const router = linkRouter();
    await router.push({ path: '/change-password', query: redirect === null ? {} : { redirect } });
    const replace = vi.spyOn(router, 'replace').mockResolvedValue();
    const push = vi.spyOn(router, 'push').mockResolvedValue();

    const wrapper = mountWithPlugins(ChangePasswordPage, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, replace, push, users: useUsersStore(pinia), authentication: useAuthenticationStore(pinia) };
}

async function typePasswords(wrapper, current, next, confirmation = next) {
    await typeInto(wrapper, 'Current Password', current);
    await typeInto(wrapper, 'New Password', next);
    await typeInto(wrapper, 'Confirm New Password', confirmation);
}

async function click(target) {
    await target.trigger('click');
    await flushPromises();
}

describe('ChangePasswordPage', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    it('says why, and asks for the current password, a new one and the new one again, hidden', async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.text()).toContain('An admin set your password. Choose your own before you go on.');
        expect(fieldLabels(wrapper)).toEqual(FIELDS);
        expect(FIELDS.map(label => inputLabelled(wrapper, label).attributes('type')))
            .toEqual(['password', 'password', 'password']);
    });

    it('offers nothing else of the portal but logging out', async () => {
        const { wrapper } = await mountPage();

        expect(wrapper.findAll('button, a').map(each => each.text())).toEqual(['Log out', 'Change']);
    });

    it('is not possible before anything is typed', async () => {
        const { wrapper } = await mountPage();

        expect(buttonLabelled(wrapper, 'Change').attributes('disabled')).toBeDefined();
    });

    it('is possible once all three are typed', async () => {
        const { wrapper } = await mountPage();

        await typePasswords(wrapper, 'the-admins-password', 'their-own-password');

        expect(buttonLabelled(wrapper, 'Change').attributes('disabled')).toBeUndefined();
    });

    it.each([
        ['a new one under 12 characters', 'elevenchars', 'elevenchars', 'New Password', 'At least 12 characters'],
        ['the new one the same as the current', 'the-admins-password', 'the-admins-password', 'New Password',
            'Must differ from the current password'],
        ["a confirmation that doesn't match", 'their-own-password', 'their-own-passw0rd', 'Confirm New Password',
            "Doesn't match the new password"],
    ])('is not possible, and says why, with %s', async (_, next, confirmation, field, message) => {
        const { wrapper } = await mountPage();

        await typePasswords(wrapper, 'the-admins-password', next, confirmation);

        expect(buttonLabelled(wrapper, 'Change').attributes('disabled')).toBeDefined();
        expect(fieldLabelled(wrapper, field).text()).toContain(message);
    });

    it('changes it, then goes on to where they were going, and says so there', async () => {
        const { wrapper, replace, users, authentication } = await mountPage();
        users.changeOwnPassword.mockResolvedValue(true);
        await typePasswords(wrapper, 'the-admins-password', 'their-own-password');

        await click(buttonLabelled(wrapper, 'Change'));

        expect(users.changeOwnPassword).toHaveBeenCalledWith(
            { currentPassword: 'the-admins-password', newPassword: 'their-own-password' }, { announce: false });
        expect(authentication.passwordChanged).toHaveBeenCalled();
        expect(replace).toHaveBeenCalledWith('/admin/users?status=active');
        expect(lastMessage()).toEqual({ color: 'success', text: 'Password changed. Your other sessions have ended.' });
    });

    // An application's sign-in carries on
    it('goes on to an authorization request', async () => {
        const request = '/authorize?response_type=code&client_id=app-1&state=x%26y';
        const { wrapper, replace, users } = await mountPage(request);
        users.changeOwnPassword.mockResolvedValue(true);
        await typePasswords(wrapper, 'the-admins-password', 'their-own-password');

        await click(buttonLabelled(wrapper, 'Change'));

        expect(replace).toHaveBeenCalledWith(request);
    });

    it.each([
        ['nowhere', null],
        ['another site', '//evil.test/steal'],
        ['a full address', 'https://evil.test/steal'],
    ])('goes on to My Applications when the way on is %s', async (_, redirect) => {
        const { wrapper, replace, users } = await mountPage(redirect);
        users.changeOwnPassword.mockResolvedValue(true);
        await typePasswords(wrapper, 'the-admins-password', 'their-own-password');

        await click(buttonLabelled(wrapper, 'Change'));

        expect(replace).toHaveBeenCalledWith('/dashboard/applications');
    });

    // The store has said what failed
    it('stays, with what was typed, when the change fails', async () => {
        const { wrapper, replace, users, authentication } = await mountPage();
        users.changeOwnPassword.mockResolvedValue(false);
        await typePasswords(wrapper, 'the-wrong-password', 'their-own-password');

        await click(buttonLabelled(wrapper, 'Change'));

        expect(authentication.passwordChanged).not.toHaveBeenCalled();
        expect(replace).not.toHaveBeenCalled();
        expect(messages()).toEqual([]);
        expect(inputLabelled(wrapper, 'Current Password').element.value).toBe('the-wrong-password');
        expect(buttonLabelled(wrapper, 'Change').attributes('disabled')).toBeUndefined();
    });

    it('logs out, to the login page', async () => {
        const { wrapper, push, authentication } = await mountPage();
        authentication.logout.mockResolvedValue(null);

        await click(buttonLabelled(wrapper, 'Log out'));

        expect(authentication.logout).toHaveBeenCalled();
        expect(push).toHaveBeenCalledWith({ name: 'Login' });
    });

    it('says so when the service could not end the session', async () => {
        const { wrapper, authentication } = await mountPage();
        authentication.logout.mockResolvedValue("Logged out here, but the service couldn't end the session");

        await click(buttonLabelled(wrapper, 'Log out'));

        expect(lastMessage()).toEqual({
            color: 'warning', text: "Logged out here, but the service couldn't end the session",
        });
    });
});
