import { expectPressed, expectUrl, expectValue, expectVisible } from './assertions';
import { urlOf } from './urls';

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The search field above an admin list, and the Users page's status chips, as
 * Playwright sees them. The filters live in the page's URL query, so a trip
 * away and Back again keeps them.
 *
 * Not a page driver: page drivers build one to share its locators.
 */
export function createListFilters(page, { path, searchLabel, noMatch }) {
    const main = page.getByRole('main');
    const searchField = main.getByRole('textbox', { name: searchLabel, exact: true });
    const statusChip = label => main.getByRole('group', { name: 'Status', exact: true })
        .getByRole('button', { name: label, exact: true });

    return {
        async search(text) {
            await searchField.fill(text);
        },

        async pickStatus(label) {
            await statusChip(label).click();
        },

        async goBack() {
            await page.goBack();
        },

        /** The field still reads `text`, and the page's URL still carries it, with any other filter. */
        async searchIsKept(text, what) {
            const search = new URLSearchParams({ search: text }).toString();
            await expectUrl(page, new RegExp(`^${escaped(urlOf(path))}\\?(.+&)?${escaped(search)}(&|$)`), what);
            await expectValue(searchField, text, what);
        },

        async statusIsPicked(label, what) {
            await expectPressed(statusChip(label), what);
        },

        async showsNoMatch(what) {
            await expectVisible(main.getByText(noMatch, { exact: true }), what);
        },
    };
}
