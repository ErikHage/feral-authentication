import {
    expectCount, expectDisabled, expectEnabled, expectMessageShown, expectUrl, expectValue, expectVisible,
} from './assertions';
import { messageSaying } from './messages';
import { chooseKey, selectField } from './select';
import { urlOf } from './urls';

/**
 * An application's details page, as Playwright sees it. Its path holds the
 * application's id, so it's reached from the applications page, not opened.
 */
export function createApplicationDetailsPageDriver(page) {
    const main = page.getByRole('main');
    const heading = main.getByRole('heading', { name: 'Application Details' });
    // By its accessible name, which leaves out a required field's hidden "*"
    const field = label => main.getByRole('textbox', { name: label, exact: true });
    const saveButton = main.getByRole('button', { name: 'Save' });
    // The message under the field labelled `label`: the field names it in aria-describedby
    const messageUnder = async (label, message) => {
        const ids = (await field(label).getAttribute('aria-describedby')).split(' ');
        return page.locator(ids.map(id => `[id="${id}"]`).join(', ')).filter({ hasText: message });
    };

    // Dialogs open outside main
    const rotateDialog = page.getByRole('dialog').filter({ hasText: 'Choose New Key' });
    const rotateSaveButton = rotateDialog.getByRole('button', { name: 'Save' });

    const openRotateDialog = () => main.getByRole('button', { name: 'Rotate Key' }).click();
    const chooseNewKey = key => chooseKey(page, selectField(page, rotateDialog, 'Key'), key);

    return {
        /** The previous key's fields show only after a rotation. */
        async showsApplication({ applicationName, applicationUrl, scope }, key, previousKey) {
            const what = `showing the details of ${applicationName}`;

            await expectUrl(page, new RegExp(`^${urlOf('admin/applications/')}[0-9a-f-]{36}$`), what);
            await expectVisible(heading, what);
            await expectValue(field('Application Name'), applicationName, what);
            await expectValue(field('Application Landing Page'), applicationUrl, what);
            await expectValue(field('Roles Scope'), scope, what);
            await expectValue(field('Key Pair Name'), key.keyName, what);
            await expectValue(field('Key Pair Algorithm'), key.algorithm, what);
            if (previousKey === undefined) {
                await expectCount(field('Previous Key Pair Name'), 0, what);
                await expectCount(field('Previous Key Pair Algorithm'), 0, what);
            } else {
                await expectValue(field('Previous Key Pair Name'), previousKey.keyName, what);
                await expectValue(field('Previous Key Pair Algorithm'), previousKey.algorithm, what);
            }
        },

        async rotateKey(key) {
            await openRotateDialog();
            await chooseNewKey(key);
            await rotateSaveButton.click();
        },

        openRotateDialog,

        chooseNewKey,

        async cannotRotateWithoutAKey() {
            const what = 'rotating to no key';

            await expectVisible(rotateDialog, what);
            await expectDisabled(rotateSaveButton, what);
        },

        async canRotate({ keyName }) {
            await expectEnabled(rotateSaveButton, `rotating to ${keyName}`);
        },

        async changeName(applicationName) {
            await field('Application Name').fill(applicationName);
        },

        async save() {
            await saveButton.click();
        },

        async cannotSaveAnEmptyName() {
            const what = 'saving an empty application name';

            await expectVisible(await messageUnder('Application Name', 'This field is required'), what);
            await expectDisabled(saveButton, what);
        },

        /**
         * The page says so, then shows the name as reloaded from the service.
         * Save is enabled until the reload, so it being disabled is the sign
         * the field now shows the saved name, not the typed one.
         */
        async savesTheName({ applicationName }, newName) {
            const what = `renaming ${applicationName} to ${newName}`;

            await expectMessageShown(messageSaying(page, `Application ${newName} saved`), what);
            await expectDisabled(saveButton, what);
            await expectValue(field('Application Name'), newName, what);
        },
    };
}
