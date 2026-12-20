import axios from 'axios';
import auditApi from '@/api/audit-api';

vi.mock('axios');

const baseUrl = 'https://api.test/feral-authentication-service/v0';
const headers = { 'x-feral-auth-token': 'a-token' };

describe('auditApi', () => {
    afterEach(() => {
        vi.resetAllMocks();
    });

    it('fetches a page of events with the filters and cursor given', async () => {
        axios.get.mockResolvedValue({ data: { events: [], nextCursor: null } });

        const page = await auditApi.fetchEvents('a-token', { action: 'user.created', targetType: 'user' }, 'cursor-1');

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/audit-events`, {
            headers, params: { action: 'user.created', targetType: 'user', cursor: 'cursor-1' },
        });
        expect(page).toEqual({ events: [], nextCursor: null });
    });

    it('sends no filter that is empty, and no cursor for the first page', async () => {
        axios.get.mockResolvedValue({ data: { events: [], nextCursor: null } });

        await auditApi.fetchEvents('a-token', { actorId: '', action: null, targetType: undefined }, undefined);

        expect(axios.get).toHaveBeenCalledWith(`${baseUrl}/audit-events`, { headers, params: {} });
    });
});
