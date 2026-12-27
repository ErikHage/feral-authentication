import {
    actions, actionTitle, dayRangeBounds, detailsLine, filtersFromQuery, serviceFilters, targetTypeTitle,
} from '@/utils/audit';

// vitest.config.js runs every spec in America/New_York
describe('audit', () => {
    it('names each of the 32 actions the service records, once', () => {
        expect(actions).toHaveLength(32);
        expect(new Set(actions.map(action => action.value)).size).toBe(32);
    });

    it('puts an action and a target type in words', () => {
        expect(actionTitle('user.suspension_lifted')).toBe('User suspension lifted');
        expect(targetTypeTitle('application')).toBe('Application');
    });

    it('shows an action it does not know as the service sent it', () => {
        expect(actionTitle('client.secret_created')).toBe('client.secret_created');
    });

    describe('detailsLine', () => {
        it('lists each change, from and to', () => {
            expect(detailsLine({
                action: 'user.updated',
                details: { changes: { firstName: { from: 'Bob', to: 'Robert' }, lastName: { from: 'Jones', to: 'Smith' } } },
            })).toBe('First name: Bob → Robert · Last name: Jones → Smith');
        });

        it('says none for a value cleared or set from nothing', () => {
            expect(detailsLine({
                action: 'application.updated',
                details: { changes: { redirectUri: { from: 'https://a.test/cb', to: null } } },
            })).toBe('Redirect URI: https://a.test/cb → none');
        });

        it.each([
            ['user.created', { username: 'alice', firstName: 'Alice', lastName: 'Smith', email: 'a@x.test' },
                'Name: Alice Smith · Email: a@x.test'],
            ['user.application_granted', { applicationId: 'app-1', applicationName: 'Billing' }, 'Application: Billing'],
            ['user.role_removed', { roleId: 'role-1', roleName: 'reader', applicationId: 'app-1' }, 'Role: reader'],
            ['role.permission_added', { permissionId: 'p-1', permissionName: 'read' }, 'Permission: read'],
            ['role.created', { applicationId: 'app-1', name: 'reader', description: 'Reads' }, 'Description: Reads'],
            ['application.created', { applicationName: 'Billing', applicationUrl: 'https://b.test', redirectUri: null },
                'URL: https://b.test · Redirect URI: none'],
            ['application.client_secret_created', { secretId: 's-1', secretName: 'live' }, 'Secret: live'],
            ['application.client_secret_deleted', { secretId: 's-1', secretName: 'live' }, 'Secret: live'],
            ['application.client_access_granted', { applicationId: 'app-1', applicationName: 'Feral' }, 'Application: Feral'],
            ['application.client_access_removed', { applicationId: 'app-1', applicationName: 'Feral' }, 'Application: Feral'],
            ['application.client_role_granted', { roleId: 'r-1', roleName: 'user_reader', applicationId: 'app-1' }, 'Role: user_reader'],
            ['application.client_role_removed', { roleId: 'r-1', roleName: 'user_reader', applicationId: 'app-1' }, 'Role: user_reader'],
            ['application.key_rotated', { fromKeyId: 'key-1', toKeyId: 'key-2' }, 'Key: key-1 → key-2'],
            ['key.generated', { algorithm: 'EdDSA', expiration: '2027-01-01T00:00:00.000Z' },
                'Algorithm: EdDSA · Expires: Dec 31, 2026, 7:00 PM'],
        ])('describes %s', (action, details, line) => {
            expect(detailsLine({ action, details })).toBe(line);
        });

        it.each(['user.suspended', 'user.deleted', 'session.ended'])('shows nothing for %s', action => {
            expect(detailsLine({ action, details: { userId: 'user-1', applicationId: 'app-1' } })).toBe('');
        });
    });

    it('spans whole days in local time, to the start of the day after the last', () => {
        expect(dayRangeBounds('2026-12-01', '2026-12-20')).toEqual({
            from: '2026-12-01T05:00:00.000Z',
            to: '2026-12-21T05:00:00.000Z',
        });
    });

    describe('filtersFromQuery', () => {
        it('takes each filter in the query', () => {
            expect(filtersFromQuery({
                actorId: 'user-1', action: 'user.created', targetType: 'user', targetId: 'user-2',
                from: '2026-12-01', to: '2026-12-20',
            })).toEqual({
                actorId: 'user-1', action: 'user.created', targetType: 'user', targetId: 'user-2',
                from: '2026-12-01', to: '2026-12-20',
            });
        });

        it.each([
            ['a value given twice', { action: ['user.created', 'user.deleted'] }, {}],
            ['an empty value', { actorId: '' }, {}],
            ['a target id without its type', { targetId: 'user-2' }, {}],
            ['a day that is no day', { from: 'yesterday', to: '2026-12-20' }, {}],
            ['half a range', { from: '2026-12-01' }, {}],
            ['an unknown key', { page: '2' }, {}],
        ])('leaves out %s', (_case, query, filters) => {
            expect(filtersFromQuery(query)).toEqual(filters);
        });
    });

    it('sends a range of days as the times the service takes', () => {
        expect(serviceFilters({ action: 'user.created', from: '2026-12-01', to: '2026-12-01' })).toEqual({
            action: 'user.created', from: '2026-12-01T05:00:00.000Z', to: '2026-12-02T05:00:00.000Z',
        });
    });
});
