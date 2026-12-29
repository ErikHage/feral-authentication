import { activeViewFor, crumbsFor, sections } from '@/utils/navigation';

describe('navigation', () => {
    it('links every page, under User and Admin, each to its route by name', () => {
        expect(sections.map(section => section.label)).toEqual(['User', 'Admin']);
        expect(sections.flatMap(section => section.items.map(item => [item.title, item.to]))).toEqual([
            ['My Applications', '/dashboard/applications'],
            ['Profile', '/dashboard/profile'],
            ['Sessions', '/dashboard/sessions'],
            ['Users', '/admin/users'],
            ['Authorization', '/admin/authorization'],
            ['Keys', '/admin/keys'],
            ['Applications', '/admin/applications'],
            ['Audit Log', '/admin/audit-log'],
        ]);
    });

    it.each([
        ['/dashboard/applications', 'ApplicationPicker'],
        ['/admin/applications', 'ApplicationsAdmin'],
        ['/admin/applications/app-1', 'ApplicationsAdmin'],
        ['/admin/authorization/user-1', 'AuthorizationAdmin'],
        ['/admin/usersx', ''],
        ['/login', ''],
    ])('makes %s the link %j', (path, value) => {
        expect(activeViewFor(path)).toBe(value);
    });

    describe('crumbsFor', () => {
        const game = { list: 'ApplicationsAdmin', id: 'app-1', title: 'Game' };
        const signing = { list: 'KeysAdmin', id: 'key-1', title: 'signing' };
        const alice = { list: 'UsersAdmin', id: 'user-1', title: 'alice' };
        const named = [game, signing, alice];
        const user = { title: 'User', to: '/dashboard/applications' };
        const admin = { title: 'Admin', to: '/admin/users' };
        const applications = { title: 'Applications', to: '/admin/applications' };
        const keys = { title: 'Keys', to: '/admin/keys' };

        it.each([
            ['/dashboard/applications', [user, { title: 'My Applications' }]],
            ['/dashboard/sessions', [user, { title: 'Sessions' }]],
            ['/admin/users', [admin, { title: 'Users' }]],
            ['/admin/applications', [admin, { title: 'Applications' }]],
        ])("leads from the section, linked to its first page, to %s's page", (path, crumbs) => {
            expect(crumbsFor(path, named, false, {})).toEqual(crumbs);
        });

        it('leads from Applications, as a link, to the application on its details', () => {
            expect(crumbsFor('/admin/applications/app-1', named, false, {}))
                .toEqual([admin, applications, { title: 'Game' }]);
        });

        it('leads back to Applications as it was last filtered', () => {
            expect(crumbsFor('/admin/applications/app-1', named, false, { ApplicationsAdmin: { search: 'ga me' } }))
                .toEqual([admin, { ...applications, to: '/admin/applications?search=ga+me' }, { title: 'Game' }]);
        });

        it('leads back to Users, from a user\'s sessions, as it was last filtered', () => {
            expect(crumbsFor('/admin/users/user-1/sessions', named, false, { UsersAdmin: { search: 'bob', status: 'active' } }))
                .toEqual([{ ...admin }, { title: 'Users', to: '/admin/users?search=bob&status=active' }]);
        });

        // The section's crumb is the area, not the list
        it('leads to the section unfiltered', () => {
            expect(crumbsFor('/admin/users/user-1/sessions', named, false, { UsersAdmin: { search: 'bob' } })[0]).toEqual(admin);
        });

        it('leads back to a list with no filters left as the plain list', () => {
            expect(crumbsFor('/admin/applications/app-1', named, false, { ApplicationsAdmin: {} }))
                .toEqual([admin, applications, { title: 'Game' }]);
        });

        it('leads from Keys, as a link, to the key on its details', () => {
            expect(crumbsFor('/admin/keys/key-1', named, false, {})).toEqual([admin, keys, { title: 'signing' }]);
        });

        it('leads from Users, as a link, to the user on their details, back to Users as it was last filtered', () => {
            expect(crumbsFor('/admin/users/user-1', named, false, { UsersAdmin: { status: 'suspended' } }))
                .toEqual([admin, { title: 'Users', to: '/admin/users?status=suspended' }, { title: 'alice' }]);
        });

        it("stops at Users until the page's user has loaded, or for an unknown id", () => {
            expect(crumbsFor('/admin/users/user-1', [game, signing], false, {})).toEqual([admin, { title: 'Users', to: '/admin/users' }]);
        });

        it("stops at Applications until the page's application has loaded, or for an unknown id", () => {
            expect(crumbsFor('/admin/applications/app-1', [undefined, signing], false, {})).toEqual([admin, applications]);
        });

        it("stops at Keys until the page's key has loaded, or for an unknown id", () => {
            expect(crumbsFor('/admin/keys/key-1', [game, null], false, {})).toEqual([admin, keys]);
        });

        it("stops at Applications when the last application selected is another page's", () => {
            expect(crumbsFor('/admin/applications/app-2', named, false, {})).toEqual([admin, applications]);
        });

        // A key and an application could share an id; each is found under its own list
        it("doesn't name a key's crumb with an application of the same id", () => {
            expect(crumbsFor('/admin/keys/app-1', named, false, {})).toEqual([admin, keys]);
        });

        it.each([
            ['/dashboard/profile', [{ title: 'Profile' }]],
            ['/admin/applications/app-1', [{ title: 'Game' }]],
        ])('shows only the last crumb for %s on a small screen', (path, crumbs) => {
            expect(crumbsFor(path, named, true)).toEqual(crumbs);
        });

        it.each(['/login', '/unknown'])('has none for %s, under no link', path => {
            expect(crumbsFor(path, named, false, {})).toEqual([]);
        });
    });
});
