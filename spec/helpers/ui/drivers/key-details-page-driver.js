import { expectCount, expectText, expectThat, expectUrl, expectVisible } from './assertions';
import { createDataTable } from './data-table';
import { localTimeAsShown } from './times';
import { openPath, urlOf } from './urls';

// The id in the path is the service's, which a test never sees
const keyUrl = new RegExp(`^${urlOf('admin/keys/').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^/]+$`);

// An id no key has: the service answers 404 for it
const unknownKeyPath = 'admin/keys/ui-no-such-key';

/**
 * One key pair's details page, as Playwright sees it: its details, each
 * text in a group its label names, its public key, and a table of the applications that use it, whose
 * rows are found by application name. Its path holds the key's id, so it's
 * reached from the keys page or an application's page, not opened; an
 * unknown id is opened, to see the page say so.
 */
export function createKeyDetailsPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'Key Details' });
    // Each detail is a group named by its label, as a screen reader finds it
    const detail = label => main.getByRole('group', { name: label, exact: true });
    const publicKey = main.getByLabel('Public Key', { exact: true });
    // In the expiration, so it's read as part of it
    const expiredChip = detail('Expiration').getByText('Expired', { exact: true });
    const applications = createDataTable(page);

    return {
        async showsKey({ keyName, algorithm, expiration }) {
            const what = `showing the details of the key ${keyName}`;
            const { asShown } = await localTimeAsShown(page, expiration);

            await expectUrl(page, keyUrl, what);
            await expectVisible(heading, what);
            await expectText(detail('Key Name'), keyName, what);
            await expectText(detail('Algorithm'), algorithm, what);
            // By itself, as an Expired chip may follow it
            await expectVisible(detail('Expiration').getByText(asShown, { exact: true }), what);
            const id = (await detail('Key Id').textContent()).trim();
            expectThat(page.url() === urlOf(`admin/keys/${id}`), `the id in the url, ${page.url()}`, id, what);
            // Its own text is the service's, so its shape is what's checked: one PEM public key, never a private one
            await expectText(publicKey, /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+\n-----END PUBLIC KEY-----\s*$/, what);
        },

        async marksTheKeyExpired({ keyName }) {
            await expectVisible(expiredChip, `marking the key ${keyName} expired`);
        },

        async doesNotMarkTheKeyExpired({ keyName }) {
            const what = `leaving the key ${keyName} unmarked, as it hasn't expired`;

            await expectVisible(detail('Expiration'), what);
            await expectCount(expiredChip, 0, what);
        },

        /** `use` is Current or Previous. */
        async listsApplication(applicationName, use) {
            const what = `listing ${applicationName} as using the key, as its ${use} key`;

            await applications.showRow(applicationName, what);
            await expectText(applications.detailsIn(applicationName), [applicationName, use], what);
        },

        async listsNoApplication() {
            const what = 'listing no application using the key';

            await expectVisible(main.getByText('No application uses this key', { exact: true }), what);
        },

        async openApplication(applicationName) {
            await applications.showRow(applicationName, `opening ${applicationName} from the key`);
            await applications.row(applicationName).getByRole('link', { name: applicationName, exact: true }).click();
        },

        async openUnknownKey() {
            await openPath(page, unknownKeyPath);
        },

        async saysThereIsNoSuchKey() {
            const what = 'opening the page of a key that does not exist';

            await expectUrl(page, urlOf(unknownKeyPath), what);
            await expectVisible(heading, what);
            await expectVisible(main.getByText('No key with this id', { exact: true }), what);
            await expectCount(detail('Key Name'), 0, what);
        },
    };
}
