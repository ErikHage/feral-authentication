import {
    expectDisabled, expectEnabled, expectMessageShown, expectText, expectValue, expectVisible,
} from './assertions';
import { messageSaying } from './messages';
import { createRoutedPageDriver } from './routed-page-driver';

/** The logged-in user's profile page, as Playwright sees it. */
export function createProfilePageDriver(page) {
    const main = page.getByRole('main');
    const personalDetails = main.getByText('Personal Details', { exact: true });
    // The user's full name
    const heading = main.getByRole('heading', { level: 1 });
    // By its accessible name, which leaves out a required field's hidden "*"
    const field = label => main.getByRole('textbox', { name: label, exact: true });
    // A detail that can't be changed is text in a group named by its label, as a screen reader finds it
    const detail = label => main.getByRole('group', { name: label, exact: true });
    const saveButton = main.getByRole('button', { name: 'Save' });
    // The message under the field labelled `label`: the field names it in aria-describedby
    const messageUnder = async (label, message) => {
        const ids = (await field(label).getAttribute('aria-describedby')).split(' ');
        return page.locator(ids.map(id => `[id="${id}"]`).join(', ')).filter({ hasText: message });
    };

    return {
        ...createRoutedPageDriver(page, {
            name: 'the profile page',
            path: 'dashboard/profile',
            marker: () => personalDetails,
        }),

        /** The Access card has a card for the application, each role in it a chip. */
        async showsAccess(application, roles) {
            const what = `showing access to ${application} with ${roles.length ? roles.join(', ') : 'no roles'}`;
            const card = main.getByRole('region', { name: application, exact: true });

            await expectVisible(card, what);
            for (const role of roles) {
                await expectVisible(card.getByText(role, { exact: true }), what);
            }
            if (roles.length === 0) {
                await expectVisible(card.getByText('No roles', { exact: true }), what);
            }
        },

        async showsUser({ firstName, lastName, username, email }) {
            const what = `showing ${username} their profile`;

            await expectText(heading, `${firstName} ${lastName}`, what);
            await expectValue(field('First Name'), firstName, what);
            await expectValue(field('Last Name'), lastName, what);
            await expectText(detail('Username'), username, what);
            await expectText(detail('Email'), email, what);
            await expectText(detail('Suspended'), 'No', what);
        },

        async changeFirstName(firstName) {
            await field('First Name').fill(firstName);
        },

        async save() {
            await saveButton.click();
        },

        async savedDetails() {
            await expectMessageShown(messageSaying(page, 'User updated successfully!'), 'saving the profile');
        },

        async cannotSaveAnEmptyFirstName() {
            const what = 'saving an empty first name';

            await expectVisible(await messageUnder('First Name', 'This field is required'), what);
            await expectDisabled(saveButton, what);
        },

        async headingKeepsTheSavedName(firstName, lastName) {
            const what = 'editing the first name, before saving';

            // Save is enabled by the edit, so the page has re-rendered by then
            await expectEnabled(saveButton, what);
            await expectText(heading, `${firstName} ${lastName}`, what);
        },

        async showsTheNextUser(username, previousUsername) {
            const what = `showing ${username} their profile, after ${previousUsername} logged out`;

            await expectText(detail('Username'), username, what);
        },
    };
}
