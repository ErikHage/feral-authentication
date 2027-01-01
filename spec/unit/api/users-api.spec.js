import axios from 'axios';
import usersApi from '@/api/users-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const auth = { headers: { 'x-feral-auth-token': 'a-token' } };

const serviceUser = {
    userId: 'user-1',
    firstName: 'Alice',
    lastName: 'Smith',
    email: 'alice@example.test',
    username: 'alice',
    lastLogin: '2026-10-01T12:00:00Z',
    isSuspended: false,
    mustChangePassword: false,
    passwordHash: 'not-for-the-ui',
};

describe('usersApi', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.resetAllMocks();
        vi.restoreAllMocks();
    });

    describe('fetchUsers', () => {
        it('fetches every user, keeping only the displayed fields', async () => {
            axios.get.mockResolvedValue({ data: [serviceUser] });

            const users = await usersApi.fetchUsers('a-token');

            expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users`, { ...auth, params: {} });
            expect(users).toEqual([{
                userId: 'user-1',
                firstName: 'Alice',
                lastName: 'Smith',
                email: 'alice@example.test',
                username: 'alice',
                lastLogin: '2026-10-01T12:00:00Z',
                isSuspended: 'N',
                mustChangePassword: false,
            }]);
        });

        it('gives a user who never logged in no last login', async () => {
            axios.get.mockResolvedValue({ data: [{ ...serviceUser, lastLogin: null }] });

            const [user] = await usersApi.fetchUsers('a-token');

            expect(user.lastLogin).toBeNull();
        });

        it('shows a suspended user as "Y"', async () => {
            axios.get.mockResolvedValue({ data: [{ ...serviceUser, isSuspended: true }] });

            const [user] = await usersApi.fetchUsers('a-token');

            expect(user.isSuspended).toBe('Y');
        });

        it('says whether the user must change their password', async () => {
            axios.get.mockResolvedValue({ data: [{ ...serviceUser, mustChangePassword: true }] });

            const [user] = await usersApi.fetchUsers('a-token');

            expect(user.mustChangePassword).toBe(true);
        });

        it('sends the search and status, leaving out what filters nothing', async () => {
            axios.get.mockResolvedValue({ data: [] });

            await usersApi.fetchUsers('a-token', { search: '  ', status: 'suspended' });

            expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users`, { ...auth, params: { status: 'suspended' } });
        });
    });

    describe('fetchUser', () => {
        it('fetches one user, as fetchUsers shows them', async () => {
            axios.get.mockResolvedValue({ data: { ...serviceUser, lastLogin: null } });

            const user = await usersApi.fetchUser('a-token', 'user-1');

            expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users/user-1`, auth);
            expect(user).toEqual({
                userId: 'user-1',
                firstName: 'Alice',
                lastName: 'Smith',
                email: 'alice@example.test',
                username: 'alice',
                lastLogin: null,
                isSuspended: 'N',
                mustChangePassword: false,
            });
        });
    });

    describe('the current user', () => {
        it('fetches the logged-in user, as fetchUsers shows them', async () => {
            axios.get.mockResolvedValue({ data: serviceUser });

            const user = await usersApi.fetchCurrentUser('a-token');

            expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/users/current`, auth);
            expect(user).toEqual({
                userId: 'user-1',
                firstName: 'Alice',
                lastName: 'Smith',
                email: 'alice@example.test',
                username: 'alice',
                lastLogin: '2026-10-01T12:00:00Z',
                isSuspended: 'N',
                mustChangePassword: false,
            });
        });

        it("updates only the logged-in user's first and last name", async () => {
            axios.put.mockResolvedValue({ data: { userId: 'user-1' } });

            const updated = await usersApi.updateCurrentUser('a-token', {
                userId: 'user-1', firstName: 'Alicia', lastName: 'Smyth', email: 'changed@example.test',
            });

            expect(axios.put).toHaveBeenCalledWith(
                `${baseUrl}/users/current`, { firstName: 'Alicia', lastName: 'Smyth' }, auth);
            expect(updated).toEqual({ userId: 'user-1' });
        });
    });

    describe('changeOwnPassword', () => {
        it("sends the logged-in user's current and new passwords", async () => {
            axios.put.mockResolvedValue({ data: '' });

            await usersApi.changeOwnPassword('a-token', {
                currentPassword: 'the-first-password', newPassword: 'the-second-password',
            });

            expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/users/current/password`,
                { currentPassword: 'the-first-password', newPassword: 'the-second-password' }, auth);
        });
    });

    describe('resetPassword', () => {
        it("sets another user's password, by their id", async () => {
            axios.put.mockResolvedValue({ data: '' });

            await usersApi.resetPassword('a-token', 'user-1', 'the-new-password', true);

            expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/users/user-1/reset-password`,
                { password: 'the-new-password', mustChangePassword: true }, auth);
        });
    });

    describe('addUser', () => {
        const newUser = {
            userId: 'user-1',
            firstName: 'Alice',
            lastName: 'Smith',
            email: 'alice@example.test',
            username: 'alice',
            password: 'secret',
            mustChangePassword: true,
        };

        it('adds a user with the given id, who may be asked to choose their own password', async () => {
            axios.post.mockResolvedValue({ data: { userId: 'user-1' } });

            const added = await usersApi.addUser('a-token', newUser);

            expect(axios.post).toHaveBeenCalledWith(`${baseUrl}/users`, newUser, auth);
            expect(added).toEqual({ userId: 'user-1' });
        });

        it('leaves out an empty id, so the service assigns one', async () => {
            axios.post.mockResolvedValue({ data: {} });

            await usersApi.addUser('a-token', { ...newUser, userId: '' });

            expect(axios.post.mock.calls[0][1].userId).toBeUndefined();
        });
    });

    it('updates only the first and last name', async () => {
        axios.put.mockResolvedValue({ data: { userId: 'user-1' } });

        const updated = await usersApi.updateUser('a-token', {
            userId: 'user-1', firstName: 'Alicia', lastName: 'Smyth', email: 'changed@example.test',
        });

        expect(axios.put).toHaveBeenCalledWith(
            `${baseUrl}/users/user-1`, { firstName: 'Alicia', lastName: 'Smyth' }, auth);
        expect(updated).toEqual({ userId: 'user-1' });
    });

    it('deletes a user', async () => {
        axios.delete.mockResolvedValue({ data: {} });

        await usersApi.deleteUser('a-token', 'user-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/users/user-1`, auth);
    });

    it('suspends a user', async () => {
        axios.put.mockResolvedValue({ data: '' });

        await usersApi.suspendUser('a-token', 'user-1');

        expect(axios.put).toHaveBeenCalledWith(`${baseUrl}/users/user-1/suspension`, {}, auth);
    });

    it('reinstates a user', async () => {
        axios.delete.mockResolvedValue({ data: '' });

        await usersApi.reinstateUser('a-token', 'user-1');

        expect(axios.delete).toHaveBeenCalledWith(`${baseUrl}/users/user-1/suspension`, auth);
    });
});
