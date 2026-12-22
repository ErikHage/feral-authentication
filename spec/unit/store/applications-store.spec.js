import { createPinia, setActivePinia } from 'pinia';
import { useApplicationsStore } from '@/store';
import applicationsApi from '@/api/applications-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage } from '../../helpers/notifications';

vi.mock('@/api/applications-api', () => ({
    default: {
        fetchApplications: vi.fn(),
        createApplication: vi.fn(),
        updateApplication: vi.fn(),
        rotateAuthenticationKey: vi.fn(),
        fetchApplicationsForUser: vi.fn(),
    },
}));

const feral = { applicationId: 'app-1', applicationName: 'Feral', keyPairId: 'key-1' };
const harvest = { applicationId: 'app-2', applicationName: 'Harvest', keyPairId: 'key-2' };

describe('useApplicationsStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useApplicationsStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no applications, none selected and no load error', () => {
        expect(store.$state).toEqual({
            applications: [],
            shownApplications: [],
            shownApplicationsLoading: false,
            shownApplicationsLoadError: null,
            shownApplicationsRequests: 0,
            userAllowedApplications: [],
            selectedApplication: null,
            loading: false,
            applicationsLoadError: null,
            userApplicationsLoadError: null,
        });
    });

    describe.each([
        ['fetchApplications', 'applications', 'applicationsLoadError', "Couldn't load the applications"],
        ['fetchApplicationsForCurrentUser', 'userAllowedApplications', 'userApplicationsLoadError', "Couldn't load your applications", 'fetchApplicationsForUser'],
    ])('%s', (action, stateKey, loadErrorKey, whatFailed, apiFunction = action) => {
        it(`loads ${stateKey} with the stored token`, async () => {
            applicationsApi[apiFunction].mockResolvedValue([feral, harvest]);

            await store[action]();

            expect(applicationsApi[apiFunction]).toHaveBeenCalledWith('a-token');
            expect(store[stateKey]).toEqual([feral, harvest]);
            expect(store.loading).toBe(false);
        });

        it('is loading while they are fetched', async () => {
            let finish;
            applicationsApi[apiFunction].mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const fetching = store[action]();

            expect(store.loading).toBe(true);
            finish([]);
            await fetching;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails', async () => {
            applicationsApi[apiFunction].mockRejectedValue(httpError(403));

            await store[action]();

            expect(store[stateKey]).toEqual([]);
            expect(store.loading).toBe(false);
            expect(store[loadErrorKey]).toBe(`${whatFailed}: you don't have permission`);
        });
    });

    describe('fetchShownApplications', () => {
        it('loads the applications the filters match, with the stored token', async () => {
            applicationsApi.fetchApplications.mockResolvedValue([feral]);

            await store.fetchShownApplications({ search: 'al', status: null });

            expect(applicationsApi.fetchApplications).toHaveBeenCalledWith('a-token', { search: 'al', status: null });
            expect(store.shownApplications).toEqual([feral]);
            expect(store.shownApplicationsLoading).toBe(false);
        });

        it('says why the applications could not be loaded', async () => {
            applicationsApi.fetchApplications.mockRejectedValue(httpError(500));

            await store.fetchShownApplications({});

            expect(store.shownApplicationsLoadError).toContain("Couldn't load the applications");
            expect(store.shownApplicationsLoading).toBe(false);
        });

        // Typing sends a request per pause, and they can come back out of order
        it('keeps the answer to the last request, whichever comes back first', async () => {
            let answerFirst;
            applicationsApi.fetchApplications
                .mockReturnValueOnce(new Promise(resolve => { answerFirst = resolve; }))
                .mockResolvedValueOnce([harvest]);

            const first = store.fetchShownApplications({ search: 'a' });
            await store.fetchShownApplications({ search: 'b' });
            answerFirst([feral]);
            await first;

            expect(store.shownApplications).toEqual([harvest]);
        });

        it('ignores a failure of a request that a later one replaced', async () => {
            let failFirst;
            applicationsApi.fetchApplications
                .mockReturnValueOnce(new Promise((_, reject) => { failFirst = reject; }))
                .mockResolvedValueOnce([harvest]);

            const first = store.fetchShownApplications({ search: 'a' });
            await store.fetchShownApplications({ search: 'b' });
            failFirst(httpError(500));
            await first;

            expect(store.shownApplicationsLoadError).toBeNull();
            expect(store.shownApplications).toEqual([harvest]);
        });
    });

    describe('selectApplication', () => {
        it('selects a listed application', async () => {
            store.$patch({ applications: [feral, harvest] });

            await store.selectApplication('app-2');

            expect(store.selectedApplication).toEqual({ applicationDetails: harvest });
            expect(store.loading).toBe(false);
        });

        it('selects nothing for an unlisted application', async () => {
            store.$patch({ applications: [feral] });

            await store.selectApplication('app-9');

            expect(store.selectedApplication).toEqual({ applicationDetails: undefined });
        });
    });

    describe('createApplication', () => {
        const newApplication = {
            applicationName: 'New', applicationUrl: 'https://new.test',
            keyName: 'New 1', algorithm: 'EdDSA', expiration: '2028-12-01T10:00',
        };

        it('creates the application with the stored token, and names it in the message', async () => {
            applicationsApi.createApplication.mockResolvedValue({ applicationId: 'app-3' });

            await store.createApplication(newApplication);

            expect(applicationsApi.createApplication).toHaveBeenCalledWith('a-token', newApplication);
            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Application New created' });
        });

        it('is loading while the application is created', async () => {
            let finish;
            applicationsApi.createApplication.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const creating = store.createApplication(newApplication);

            expect(store.loading).toBe(true);
            finish({});
            await creating;
            expect(store.loading).toBe(false);
        });

        it('shows the error when it fails', async () => {
            applicationsApi.createApplication.mockRejectedValue(httpError(500));

            await store.createApplication(newApplication);

            expect(store.loading).toBe(false);
            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't create the application New: the service failed (500)" });
        });

        // Its key is its own, so only the name can be taken
        it('says another application has the name, when the service finds one (409)', async () => {
            applicationsApi.createApplication.mockRejectedValue(httpError(409));

            await store.createApplication(newApplication);

            expect(lastMessage()).toEqual({
                color: 'error',
                text: "Couldn't create the application New: another application has that name",
            });
        });

        it("says why the service can't take the redirect URI (400)", async () => {
            applicationsApi.createApplication.mockRejectedValue(httpError(400));

            await store.createApplication(newApplication);

            expect(lastMessage().text).toBe("Couldn't create the application New: "
                + 'the redirect URI must be a full https URL, or http on localhost, with no #fragment, '
                + "and the key's expiration must not have passed");
        });
    });

    describe('updateApplication', () => {
        const changed = { ...feral, applicationName: 'Feral 2' };

        it('saves the application with the stored token, names it in the message, and says it saved', async () => {
            applicationsApi.updateApplication.mockResolvedValue(changed);

            const saved = await store.updateApplication(changed);

            expect(applicationsApi.updateApplication).toHaveBeenCalledWith('a-token', changed);
            expect(saved).toBe(true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Application Feral 2 saved' });
        });

        it('says another application has the name, when the service finds one (409)', async () => {
            applicationsApi.updateApplication.mockRejectedValue(httpError(409));

            const saved = await store.updateApplication(changed);

            expect(saved).toBe(false);
            expect(lastMessage()).toEqual({
                color: 'error',
                text: "Couldn't save the application Feral 2: another application has that name",
            });
        });

        it('shows the error when it fails', async () => {
            applicationsApi.updateApplication.mockRejectedValue(httpError(500));

            const saved = await store.updateApplication(changed);

            expect(saved).toBe(false);
            expect(lastMessage().text).toBe("Couldn't save the application Feral 2: the service failed (500)");
        });

        it("says why the service can't take the redirect URI (400)", async () => {
            applicationsApi.updateApplication.mockRejectedValue(httpError(400));

            const saved = await store.updateApplication(changed);

            expect(saved).toBe(false);
            expect(lastMessage().text).toBe("Couldn't save the application Feral 2: "
                + 'the redirect URI must be a full https URL, or http on localhost, with no #fragment');
        });
    });

    describe('rotateAuthenticationKey', () => {
        const second = { keyId: 'key-2', keyName: 'second' };

        it('rotates to the key by its id with the stored token, and names it in the message', async () => {
            applicationsApi.rotateAuthenticationKey.mockResolvedValue();

            await store.rotateAuthenticationKey('app-1', second);

            expect(applicationsApi.rotateAuthenticationKey).toHaveBeenCalledWith('a-token', 'app-1', 'key-2');
            expect(lastMessage()).toEqual({ color: 'success', text: 'second is the current key' });
        });

        it('shows the error when it fails', async () => {
            applicationsApi.rotateAuthenticationKey.mockRejectedValue(httpError(400));

            await store.rotateAuthenticationKey('app-1', second);

            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't make second the current key: the service refused it (400)",
            });
        });

        // Deleted, or another application's, since the list was loaded
        it("says the key isn't the application's, when the service doesn't find it there (404)", async () => {
            applicationsApi.rotateAuthenticationKey.mockRejectedValue(httpError(404));

            await store.rotateAuthenticationKey('app-1', second);

            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't make second the current key: the key isn't one of this application's",
            });
        });

        // It can't sign. The page offers no such key, but it may have expired since the page loaded
        it('says the key has expired, when the service finds it has (409)', async () => {
            applicationsApi.rotateAuthenticationKey.mockRejectedValue(httpError(409));

            await store.rotateAuthenticationKey('app-1', second);

            expect(lastMessage().text).toBe("Couldn't make second the current key: the key has expired");
        });
    });
});
