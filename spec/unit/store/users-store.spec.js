import { createPinia, setActivePinia } from 'pinia';
import { useUsersStore } from '@/store';
import usersApi from '@/api/users-api';
import accessApi from '@/api/access-api';
import { httpError } from '../../helpers/http-errors';
import { lastMessage, messages } from '../../helpers/notifications';

vi.mock('@/api/users-api', () => ({
    default: {
        fetchUsers: vi.fn(),
        fetchUser: vi.fn(),
        fetchCurrentUser: vi.fn(),
        updateCurrentUser: vi.fn(),
        changeOwnPassword: vi.fn(),
        resetPassword: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        suspendUser: vi.fn(),
        reinstateUser: vi.fn(),
    },
}));

vi.mock('@/api/access-api', () => ({
    default: {
        fetchCurrentAccess: vi.fn(),
    },
}));

const alice = { userId: 'user-1', username: 'alice', firstName: 'Alice', lastName: 'Smith' };
const bob = { userId: 'user-2', username: 'bob', firstName: 'Bob', lastName: 'Jones' };

const billing = {
    applicationId: 'app-1', applicationName: 'Billing', roles: [{ roleId: 'role-1', name: 'reader', description: '' }],
};

describe('useUsersStore', () => {
    let store;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('feral-token', 'a-token');
        setActivePinia(createPinia());
        store = useUsersStore();
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
        vi.restoreAllMocks();
    });

    it('starts with no users, none selected or current, and no load error', () => {
        expect(store.$state).toEqual({
            users: [],
            shownUsers: [],
            shownUsersLoading: false,
            shownUsersLoadError: null,
            shownUsersRequests: 0,
            selectedUser: null,
            userDetails: null,
            userDetailsLoadError: null,
            userNotFound: false,
            currentUser: null,
            loading: false,
            usersLoadError: null,
            selectedUserLoadError: null,
            currentUserLoadError: null,
        });
    });

    describe('fetchShownUsers', () => {
        it('loads the users the filters match, with the stored token', async () => {
            usersApi.fetchUsers.mockResolvedValue([alice]);

            await store.fetchShownUsers({ search: 'al', status: null });

            expect(usersApi.fetchUsers).toHaveBeenCalledWith('a-token', { search: 'al', status: null });
            expect(store.shownUsers).toEqual([alice]);
            expect(store.shownUsersLoading).toBe(false);
        });

        it('says why the users could not be loaded', async () => {
            usersApi.fetchUsers.mockRejectedValue(httpError(500));

            await store.fetchShownUsers({});

            expect(store.shownUsersLoadError).toContain("Couldn't load the users");
            expect(store.shownUsersLoading).toBe(false);
        });

        // Typing sends a request per pause, and they can come back out of order
        it('keeps the answer to the last request, whichever comes back first', async () => {
            let answerFirst;
            usersApi.fetchUsers
                .mockReturnValueOnce(new Promise(resolve => { answerFirst = resolve; }))
                .mockResolvedValueOnce([bob]);

            const first = store.fetchShownUsers({ search: 'a' });
            await store.fetchShownUsers({ search: 'b' });
            answerFirst([alice]);
            await first;

            expect(store.shownUsers).toEqual([bob]);
        });

        it('ignores a failure of a request that a later one replaced', async () => {
            let failFirst;
            usersApi.fetchUsers
                .mockReturnValueOnce(new Promise((_, reject) => { failFirst = reject; }))
                .mockResolvedValueOnce([bob]);

            const first = store.fetchShownUsers({ search: 'a' });
            await store.fetchShownUsers({ search: 'b' });
            failFirst(httpError(500));
            await first;

            expect(store.shownUsersLoadError).toBeNull();
            expect(store.shownUsers).toEqual([bob]);
        });
    });

    describe('fetchUsers', () => {
        it('loads the users with the stored token', async () => {
            usersApi.fetchUsers.mockResolvedValue([alice, bob]);

            await store.fetchUsers();

            expect(usersApi.fetchUsers).toHaveBeenCalledWith('a-token');
            expect(store.users).toEqual([alice, bob]);
            expect(store.loading).toBe(false);
        });

        it('is loading while the users are fetched', async () => {
            let finish;
            usersApi.fetchUsers.mockReturnValue(new Promise(resolve => { finish = resolve; }));

            const fetching = store.fetchUsers();

            expect(store.loading).toBe(true);
            finish([]);
            await fetching;
            expect(store.loading).toBe(false);
        });

        it('says why when it fails', async () => {
            usersApi.fetchUsers.mockRejectedValue(httpError(403));

            await store.fetchUsers();

            expect(store.loading).toBe(false);
            expect(store.usersLoadError).toBe("Couldn't load the users: you don't have permission");
        });
    });

    describe.each([
        ['addUser', [alice], [alice], 'User added successfully!', "Couldn't add the user"],
        ['updateUser', [alice], [alice], 'User updated successfully!', "Couldn't update the user"],
        ['deleteUser', ['user-1'], ['user-1'], 'User deleted successfully.', "Couldn't delete the user"],
        ['suspendUser', ['user-1'], ['user-1'], 'User suspended.', "Couldn't suspend the user"],
        ['reinstateUser', ['user-1'], ['user-1'], 'User reinstated.', "Couldn't reinstate the user"],
    ])('%s', (action, args, apiArgs, successMessage, whatFailed) => {
        it('calls the service with the stored token and says it succeeded', async () => {
            usersApi[action].mockResolvedValue({});

            await store[action](...args);

            expect(usersApi[action]).toHaveBeenCalledWith('a-token', ...apiArgs);
            expect(lastMessage()).toEqual({ color: 'success', text: successMessage });
        });

        it('says what failed, and why', async () => {
            usersApi[action].mockRejectedValue(httpError(500));

            await store[action](...args);

            expect(lastMessage()).toEqual({ color: 'error', text: `${whatFailed}: the service failed (500)` });
        });
    });

    // The details page reloads after a save, and leaves after a delete, only when they worked
    it.each([
        ['updateUser', alice],
        ['deleteUser', 'user-1'],
    ])('%s resolves to whether it worked', async (action, arg) => {
        usersApi[action].mockResolvedValueOnce({});
        expect(await store[action](arg)).toBe(true);

        usersApi[action].mockRejectedValueOnce(httpError(500));
        expect(await store[action](arg)).toBe(false);
    });

    // Deleting the last admin would leave nobody to give the role back
    it('says the last admin cannot be deleted, when the service refuses (409)', async () => {
        usersApi.deleteUser.mockRejectedValue(httpError(409));

        await store.deleteUser('user-1');

        expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't delete the user: they are the last admin" });
    });

    // Suspending the last admin would leave nobody to reinstate them
    it('says the last admin cannot be suspended, when the service refuses (409)', async () => {
        usersApi.suspendUser.mockRejectedValue(httpError(409));

        await store.suspendUser('user-1');

        expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't suspend the user: they are the last admin" });
    });

    // Their access is the access store's: this is only who they are
    describe('fetchUserDetails', () => {
        it('loads the user with the stored token', async () => {
            usersApi.fetchUser.mockResolvedValue(alice);

            await store.fetchUserDetails('user-1');

            expect(usersApi.fetchUser).toHaveBeenCalledWith('a-token', 'user-1');
            expect(store.userDetails).toEqual(alice);
            expect(store.userNotFound).toBe(false);
            expect(store.userDetailsLoadError).toBeNull();
        });

        // The page says there's no such user, not that it couldn't load one
        it('marks an unknown user as not found, with no load error', async () => {
            usersApi.fetchUser.mockRejectedValue(httpError(404));

            await store.fetchUserDetails('user-9');

            expect(store.userNotFound).toBe(true);
            expect(store.userDetailsLoadError).toBeNull();
            expect(store.userDetails).toBeNull();
        });

        it('says why the user could not be loaded', async () => {
            usersApi.fetchUser.mockRejectedValue(httpError(500));

            await store.fetchUserDetails('user-1');

            expect(store.userDetailsLoadError).toBe("Couldn't load the user: the service failed (500)");
            expect(store.userNotFound).toBe(false);
            expect(store.userDetails).toBeNull();
        });

        // Another user's page must not show this one while it loads
        it('forgets the last user, and its failure, before loading another', async () => {
            store.$patch({ userDetails: alice, userNotFound: true, userDetailsLoadError: 'an old failure' });
            let seen;
            usersApi.fetchUser.mockImplementation(async () => {
                seen = { userDetails: store.userDetails, userNotFound: store.userNotFound, error: store.userDetailsLoadError };
                return bob;
            });

            await store.fetchUserDetails('user-2');

            expect(seen).toEqual({ userDetails: null, userNotFound: false, error: null });
            expect(store.userDetails).toEqual(bob);
        });

        // A reload after a save keeps the page shown while it loads
        it('keeps the same user shown while reloading them', async () => {
            store.$patch({ userDetails: alice });
            let seen;
            usersApi.fetchUser.mockImplementation(async () => {
                seen = store.userDetails;
                return { ...alice, firstName: 'Alicia' };
            });

            await store.fetchUserDetails('user-1');

            expect(seen).toEqual(alice);
            expect(store.userDetails.firstName).toBe('Alicia');
        });
    });

    describe('selectUser', () => {
        const carol = { userId: 'user-9', username: 'carol', firstName: 'Carol', lastName: 'White' };

        beforeEach(() => {
            store.$patch({ users: [alice, bob] });
        });

        it('takes the details of a loaded user from the list', async () => {
            await store.selectUser('user-2');

            expect(usersApi.fetchUser).not.toHaveBeenCalled();
            expect(store.selectedUser).toEqual({ details: bob });
        });

        it('fetches the details of a user it has not loaded', async () => {
            usersApi.fetchUser.mockResolvedValue(carol);

            await store.selectUser('user-9');

            expect(usersApi.fetchUser).toHaveBeenCalledWith('a-token', 'user-9');
            expect(store.selectedUser).toEqual({ details: carol });
        });

        it('selects nothing, and says why, when the user cannot be fetched', async () => {
            store.$patch({ selectedUser: { details: bob } });
            usersApi.fetchUser.mockRejectedValue(httpError(404));

            await store.selectUser('user-9');

            expect(store.selectedUser).toBeNull();
            expect(store.selectedUserLoadError).toBe("Couldn't load the user: it wasn't found");
        });

        // Choosing users in quick succession: carol answers after bob
        it('keeps the later choice when an earlier one answers last', async () => {
            let answerForCarol;
            usersApi.fetchUser.mockReturnValueOnce(new Promise(resolve => { answerForCarol = resolve; }));

            const choosingCarol = store.selectUser('user-9');
            await store.selectUser('user-2');
            answerForCarol(carol);
            await choosingCarol;

            expect(store.selectedUser.details).toEqual(bob);
        });

        it('says nothing of an earlier choice that fails after a later one', async () => {
            let failForCarol;
            usersApi.fetchUser.mockReturnValueOnce(new Promise((resolve, reject) => { failForCarol = reject; }));

            const choosingCarol = store.selectUser('user-9');
            await store.selectUser('user-2');
            failForCarol(httpError(500));
            await choosingCarol;

            expect(store.selectedUser.details).toEqual(bob);
            expect(store.selectedUserLoadError).toBeNull();
        });

        it('drops a choice still loading when the user is deselected', async () => {
            let answerForCarol;
            usersApi.fetchUser.mockReturnValueOnce(new Promise(resolve => { answerForCarol = resolve; }));

            const choosingCarol = store.selectUser('user-9');
            store.clearSelectedUser();
            answerForCarol(carol);
            await choosingCarol;

            expect(store.selectedUser).toBeNull();
        });
    });

    describe('loadCurrentUser', () => {
        it('loads the logged-in user with the applications they may log in to, and their roles in each', async () => {
            usersApi.fetchCurrentUser.mockResolvedValue(alice);
            accessApi.fetchCurrentAccess.mockResolvedValue({ userId: 'user-1', applications: [billing] });

            await store.loadCurrentUser();

            expect(usersApi.fetchCurrentUser).toHaveBeenCalledWith('a-token');
            expect(accessApi.fetchCurrentAccess).toHaveBeenCalledWith('a-token');
            expect(store.currentUser).toEqual({ details: alice, applications: [billing] });
        });

        it('loads nothing, and says why, when it fails', async () => {
            store.$patch({ currentUser: { details: bob } });
            usersApi.fetchCurrentUser.mockResolvedValue(alice);
            accessApi.fetchCurrentAccess.mockRejectedValue(httpError(500));

            await store.loadCurrentUser();

            expect(store.currentUser).toBeNull();
            expect(store.currentUserLoadError).toBe("Couldn't load your profile: the service failed (500)");
        });
    });

    describe('resetPassword', () => {
        it('resets it with the stored token, says so, and resolves to true', async () => {
            usersApi.resetPassword.mockResolvedValue(undefined);

            await expect(store.resetPassword({ userId: 'user-1', password: 'the-new-password', mustChangePassword: true }))
                .resolves.toBe(true);

            expect(usersApi.resetPassword).toHaveBeenCalledWith('a-token', 'user-1', 'the-new-password', true);
            expect(lastMessage()).toEqual({ color: 'success', text: 'Password reset.' });
        });

        it('says what failed, and why, and resolves to false', async () => {
            usersApi.resetPassword.mockRejectedValue(httpError(500));

            await expect(store.resetPassword({ userId: 'user-1', password: 'the-new-password' })).resolves.toBe(false);

            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't reset the password: the service failed (500)" });
        });
    });

    describe('changeOwnPassword', () => {
        const passwords = { currentPassword: 'the-first-password', newPassword: 'the-second-password' };

        it('changes it with the stored token, says the other sessions ended, and resolves to true', async () => {
            usersApi.changeOwnPassword.mockResolvedValue(undefined);

            await expect(store.changeOwnPassword(passwords)).resolves.toBe(true);

            expect(usersApi.changeOwnPassword).toHaveBeenCalledWith('a-token', passwords);
            expect(lastMessage()).toEqual({
                color: 'success', text: 'Password changed. Your other sessions have ended.',
            });
        });

        // A page about to change frames says so itself, once it has
        it('says nothing when asked not to', async () => {
            usersApi.changeOwnPassword.mockResolvedValue(undefined);

            await expect(store.changeOwnPassword(passwords, { announce: false })).resolves.toBe(true);

            expect(messages()).toEqual([]);
        });

        // The page checks the new one, so a 400 is the current one
        it('says the current password is wrong on a 400, and resolves to false', async () => {
            usersApi.changeOwnPassword.mockRejectedValue(httpError(400));

            await expect(store.changeOwnPassword(passwords)).resolves.toBe(false);

            expect(lastMessage()).toEqual({
                color: 'error', text: "Couldn't change your password: the current password is wrong",
            });
        });

        it('says what failed, and why, on any other failure', async () => {
            usersApi.changeOwnPassword.mockRejectedValue(httpError(500));

            await expect(store.changeOwnPassword(passwords)).resolves.toBe(false);

            expect(lastMessage().text).toBe("Couldn't change your password: the service failed (500)");
        });
    });

    describe('updateCurrentUser', () => {
        const names = { firstName: 'Alicia', lastName: 'Smith' };

        it('saves the names with the stored token, says so, and resolves to true', async () => {
            usersApi.updateCurrentUser.mockResolvedValue({});

            await expect(store.updateCurrentUser(names)).resolves.toBe(true);

            expect(usersApi.updateCurrentUser).toHaveBeenCalledWith('a-token', names);
            expect(lastMessage()).toEqual({ color: 'success', text: 'User updated successfully!' });
        });

        it('says what failed, and why, and resolves to false', async () => {
            usersApi.updateCurrentUser.mockRejectedValue(httpError(500));

            await expect(store.updateCurrentUser(names)).resolves.toBe(false);

            expect(lastMessage()).toEqual({ color: 'error', text: "Couldn't save your details: the service failed (500)" });
        });
    });

    it('clearSelectedUser deselects the user', () => {
        store.$patch({ selectedUser: { details: alice } });

        store.clearSelectedUser();

        expect(store.selectedUser).toBeNull();
    });
});
