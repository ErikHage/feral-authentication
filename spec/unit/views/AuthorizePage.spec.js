import { flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { mountWithPlugins } from '../../helpers/mount';
import { linkRouter } from '../../helpers/routers';
import { httpError, noAnswer } from '../../helpers/http-errors';
import AuthorizePage from '@/views/AuthorizePage.vue';
import applicationsApi from '@/api/applications-api';
import authorizationCodesApi from '@/api/authorization-codes-api';
import { leaveFor } from '@/utils/browser';
import { useAuthenticationStore } from '@/store';

vi.mock('@/api/authorization-codes-api', () => ({
    default: { authorize: vi.fn() },
}));
vi.mock('@/api/applications-api', () => ({
    default: { fetchApplicationsForUser: vi.fn() },
}));
vi.mock('@/utils/browser', () => ({
    leaveFor: vi.fn(),
}));

const query = {
    response_type: 'code', client_id: 'app-1', redirect_uri: 'https://app.test/callback',
    code_challenge: 'a-challenge', code_challenge_method: 'S256', state: 'a-state',
};

// The service's refusal of the application itself, with OAuth's error in the body
function refusal(error, description) {
    const err = httpError(400);
    err.response.data = { error, error_description: description };
    return err;
}

// The user's own applications, as the service lists them
const billing = { applicationId: 'app-1', applicationName: 'Billing' };
const payroll = { applicationId: 'app-2', applicationName: 'Payroll' };

// The page, signed in, as the guard leaves it. `answer` is what the service
// does with the request, and `applications` what it lists as the user's
async function mountPage(answer, applications = async () => []) {
    authorizationCodesApi.authorize.mockImplementation(answer);
    applicationsApi.fetchApplicationsForUser.mockImplementation(applications);
    const pinia = createTestingPinia({ initialState: { authentication: { token: 'a-token', isAuthenticated: true } } });
    const router = linkRouter();
    await router.push({ path: '/authorize', query });
    const replace = vi.spyOn(router, 'replace').mockResolvedValue();

    const wrapper = mountWithPlugins(AuthorizePage, { global: { plugins: [pinia, router] } });
    await flushPromises();

    return { wrapper, router, replace, store: useAuthenticationStore(pinia) };
}

describe('AuthorizePage', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.resetAllMocks();
        vi.restoreAllMocks();
    });

    it('says it is signing the user in while the service answers', async () => {
        const { wrapper } = await mountPage(() => new Promise(() => {}));

        expect(wrapper.text()).toContain('Signing you in to the application');
        expect(wrapper.findComponent({ name: 'FrSpinner' }).exists()).toBe(true);
    });

    describe("naming the application while the service answers", () => {
        const pending = () => new Promise(() => {});

        it('names it when it is one of the user\'s applications', async () => {
            const { wrapper } = await mountPage(pending, async () => [payroll, billing]);

            expect(applicationsApi.fetchApplicationsForUser).toHaveBeenCalledWith('a-token');
            expect(wrapper.text()).toContain('Signing you in to Billing…');
        });

        it('says "the application" when the user has no access to it', async () => {
            const { wrapper } = await mountPage(pending, async () => [payroll]);

            expect(wrapper.text()).toContain('Signing you in to the application…');
        });

        it('says "the application" when the user\'s applications can\'t be loaded', async () => {
            const { wrapper } = await mountPage(pending, async () => {
                throw httpError(500);
            });

            expect(wrapper.text()).toContain('Signing you in to the application…');
        });

        // The name is only for show: the sign-in doesn't wait for it
        it('asks for the code without waiting for the name', async () => {
            await mountPage(async () => 'https://app.test/callback?code=c', pending);

            expect(leaveFor).toHaveBeenCalledWith('https://app.test/callback?code=c');
        });
    });

    it("asks the service for a code with the portal's token and the application's request", async () => {
        await mountPage(async () => 'https://app.test/callback?code=c');

        expect(authorizationCodesApi.authorize).toHaveBeenCalledWith('a-token', query);
    });

    // In place of this page, so Back doesn't return to it
    it('leaves for where the service says, back to the application', async () => {
        await mountPage(async () => 'https://app.test/callback?code=c&state=a-state');

        expect(leaveFor).toHaveBeenCalledWith('https://app.test/callback?code=c&state=a-state');
    });

    describe('when the service refuses the application', () => {
        it("shows the service's reason, and stays", async () => {
            const { wrapper } = await mountPage(async () => {
                throw refusal('invalid_request', 'redirect_uri does not match the one registered');
            });

            const alert = wrapper.findComponent({ name: 'FrAlert' });
            expect(alert.text()).toContain("This application can't sign you in");
            expect(alert.text()).toContain('redirect_uri does not match the one registered');
            expect(leaveFor).not.toHaveBeenCalled();
            expect(wrapper.findComponent({ name: 'FrSpinner' }).exists()).toBe(false);
        });

        it('shows the error code when the service gives no reason', async () => {
            const { wrapper } = await mountPage(async () => { throw refusal('unauthorized_client'); });

            expect(wrapper.findComponent({ name: 'FrAlert' }).text()).toContain('unauthorized_client');
        });

        it("offers the way to the user's own applications", async () => {
            const { wrapper } = await mountPage(async () => { throw refusal('invalid_request', 'x'); });

            expect(wrapper.findComponent({ name: 'FrBtn' }).text()).toBe('Go to my applications');
            expect(wrapper.findComponent({ name: 'FrBtn' }).props('to')).toBe('/dashboard/applications');
        });
    });

    describe("when the portal's token has expired", () => {
        it('logs this visit out, and signs in again on the way back here', async () => {
            const { router, replace, store } = await mountPage(async () => { throw httpError(401); });

            expect(store.endExpiredSession).toHaveBeenCalled();
            expect(replace).toHaveBeenCalledWith({
                name: 'Login', query: { redirect: router.currentRoute.value.fullPath },
            });
            expect(router.resolve(replace.mock.calls[0][0].query.redirect).query).toEqual(query);
            expect(leaveFor).not.toHaveBeenCalled();
        });
    });

    // The guard sends them there first, but a reload that couldn't read it lets them by
    describe('when an admin asked for a new password first', () => {
        function mustChange(message = 'The password must be changed first') {
            const err = httpError(403);
            err.response.data = { errors: [{ message }] };
            return err;
        }

        it('sends them to choose it, and on to this request once they have', async () => {
            const { router, replace, store } = await mountPage(async () => { throw mustChange(); });

            expect(store.passwordMustChange).toHaveBeenCalled();
            expect(replace).toHaveBeenCalledWith({
                name: 'ChangePassword', query: { redirect: router.currentRoute.value.fullPath },
            });
            expect(router.resolve(replace.mock.calls[0][0].query.redirect).query).toEqual(query);
            expect(leaveFor).not.toHaveBeenCalled();
        });

        it('says the sign-in failed on another 403', async () => {
            const { wrapper, replace, store } = await mountPage(async () => { throw mustChange('Forbidden'); });

            expect(store.passwordMustChange).not.toHaveBeenCalled();
            expect(replace).not.toHaveBeenCalled();
            expect(wrapper.text()).toContain("Couldn't sign you in");
        });
    });

    describe('when the sign-in fails for another reason', () => {
        it.each([
            ['the service fails', httpError(500), 'The sign-in failed: the service failed (500)'],
            ['the service does not answer', noAnswer(), "The sign-in failed: the service didn't answer"],
            // A 400 with no OAuth error is not the service's refusal of the application
            ['a 400 has no OAuth error', httpError(400), 'The sign-in failed: the service refused it (400)'],
        ])('says why when %s, and stays', async (_, err, message) => {
            const { wrapper } = await mountPage(async () => { throw err; });

            const alert = wrapper.findComponent({ name: 'FrAlert' });
            expect(alert.text()).toContain("Couldn't sign you in");
            expect(alert.text()).toContain(message);
            expect(leaveFor).not.toHaveBeenCalled();
        });
    });
});
