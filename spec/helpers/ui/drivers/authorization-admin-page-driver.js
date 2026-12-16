import {
    expectChecked, expectCount, expectDisabled, expectEnabled, expectEventually, expectText, expectUrl, expectVisible,
} from './assertions';
import { createRoutedPageDriver } from './routed-page-driver';
import { openPath, urlOf } from './urls';

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The authorization admin page, as Playwright sees it: an aside of users,
 * each a link to their access, beside the chosen user's access. That is a
 * card (a region) named "Access of <username>", with the Grant an
 * application field, then a card per application they have, named for it,
 * with a switch per role of the application and Remove access.
 *
 * Each change saves at once, then reloads the user's access. A step waits
 * for that reload, so the next step doesn't act under it.
 */
export function createAuthorizationAdminPageDriver(page, serviceCalls) {
    const main = page.getByRole('main');
    const users = main.getByRole('complementary', { name: 'Users' });
    const filter = users.getByRole('textbox', { name: 'Filter users' });
    // Each link reads the username, then the name
    const userLink = username => users.getByRole('link', { name: new RegExp(`^${escaped(username)}\\b`) });

    const accessOf = username => main.getByRole('region', { name: `Access of ${username}`, exact: true });
    const card = application => main.getByRole('region', { name: application, exact: true });
    // Vuetify's switch is a checkbox to assistive tech
    const roleSwitch = (application, role) => card(application).getByRole('checkbox', { name: role, exact: true });
    const grantField = main.getByRole('combobox', { name: 'Grant an application', exact: true });
    const removeDialog = page.getByRole('dialog').filter({ hasText: 'Remove access' });

    const accessLoads = () => serviceCalls.countAnswered('GET', /\/users\/[^/]+\/access$/, 200);

    /** Runs `change`, then waits for the user's access to be loaded again. */
    async function saving(change, what) {
        const loadsBefore = accessLoads();
        await change();
        await expectEventually(() => accessLoads() > loadsBefore, "the user's access to be reloaded", what);
    }

    async function chooseUser(username) {
        await filter.fill(username);
        await userLink(username).click();
        await expectVisible(accessOf(username), `choosing ${username}`);
    }

    /**
     * Opens the page afresh, so it shows what the service holds, not what it
     * last showed. By its URL, not a reload: a reload just after a link is
     * followed can reload the page being left.
     */
    async function reloadAndChoose(username) {
        await openPath(page, 'admin/authorization');
        await chooseUser(username);
    }

    return {
        ...createRoutedPageDriver(page, {
            name: 'the authorization admin page',
            path: 'admin/authorization',
            marker: main => main.getByText('Choose a user to see and change their access', { exact: false }),
        }),

        chooseUser,

        /** Reached from a user's Manage access: their id is in the URL, and their access shown. */
        async showsUser(username) {
            const what = `showing the access of ${username}`;

            await expectUrl(page, new RegExp(`^${escaped(urlOf('admin/authorization/'))}[0-9a-f-]{36}$`), what);
            await expectVisible(accessOf(username), what);
            await expectVisible(userLink(username).and(page.locator('[aria-current]:not([aria-current="false"])')), what);
        },

        async grantApplication(username, application) {
            await chooseUser(username);
            await grantField.fill(application);
            await page.getByRole('option', { name: application, exact: true }).click();
            await saving(() => main.getByRole('button', { name: 'Grant', exact: true }).click(),
                `granting ${application} to ${username}`);
            await expectVisible(card(application), `granting ${application} to ${username}`);
        },

        async removeAccess(username, application) {
            const what = `removing ${username}'s access to ${application}`;

            await chooseUser(username);
            await card(application).getByRole('button', { name: 'Remove access' }).click();
            await expectText(removeDialog.getByText(/loses access to/),
                `${username} loses access to ${application}, and every role in it. Their sessions there end now.`, what);
            await saving(() => removeDialog.getByRole('button', { name: 'Remove access' }).click(), what);
        },

        async grantRole(username, { name, applicationName }) {
            await chooseUser(username);
            await saving(() => roleSwitch(applicationName, name).click(), `granting ${username} the role ${name}`);
        },

        async removeRole(username, { name, applicationName }) {
            await chooseUser(username);
            await saving(() => roleSwitch(applicationName, name).click(), `removing the role ${name} from ${username}`);
        },

        async showsApplication(username, application) {
            await reloadAndChoose(username);
            await expectVisible(card(application), `showing ${username}'s access to ${application}`);
        },

        /** Once the access shows, so the card's absence is the service's answer. */
        async showsNoAccessTo(username, application) {
            await reloadAndChoose(username);
            await expectCount(card(application), 0, `showing ${username} without access to ${application}`);
        },

        async showsRole(username, { name, applicationName }, held) {
            await reloadAndChoose(username);
            await expectChecked(roleSwitch(applicationName, name), held,
                `showing ${username} ${held ? 'with' : 'without'} the role ${name}`);
        },

        /** The admin's own admin role and access to this service are locked, saying why. */
        async locksOwnAdminAccess(username, application) {
            const what = `showing ${username} their own access to ${application}`;

            await reloadAndChoose(username);
            await expectDisabled(roleSwitch(application, 'admin'), what);
            await expectVisible(card(application).getByText("You can't remove your own admin role"), what);
            await expectDisabled(card(application).getByRole('button', { name: 'Remove access' }), what);
        },

        /** Another user's admin role and access to this service can be changed. */
        async leavesAdminAccessOpen(username, application) {
            const what = `showing ${username}'s access to ${application}`;

            await reloadAndChoose(username);
            await expectEnabled(roleSwitch(application, 'admin'), what);
            await expectEnabled(card(application).getByRole('button', { name: 'Remove access' }), what);
        },
    };
}
