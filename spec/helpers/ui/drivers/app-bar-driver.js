import { expectThat } from './assertions';

/**
 * The app bar at the top of every page, as Playwright sees it: FrAppShell's
 * toolbar once someone is logged in, FrAppFrame's name and theme menu otherwise. Logout
 * is in the user's menu, behind their initials. Its click asserts nothing;
 * where it leads is the destination page driver's to check.
 */
export function createAppBarDriver(page) {
    const appBar = page.getByRole('banner');
    const userMenuButton = appBar.getByRole('button', { name: /^Account: / });
    const logoutItem = page.locator('.fr-app-user-menu').getByText('Logout', { exact: true });
    const anyControl = appBar.getByRole('link').or(appBar.getByRole('button'));
    const themeMenuButton = appBar.getByRole('button', { name: 'Theme', exact: true });

    return {
        async logOut() {
            await userMenuButton.click();
            await logoutItem.click();
        },

        /**
         * Reads the app bar once, without retrying: a retrying check would pass
         * while the page is still rendering. Call it after a step that proves
         * the page has settled.
         */
        async offersOnlyTheThemeMenu() {
            const count = await anyControl.count();
            const themeMenus = await themeMenuButton.count();

            expectThat(count === 1 && themeMenus === 1, 'the theme menu alone in the app bar',
                `${count} links or buttons, ${themeMenus} of them the theme menu`, 'checking the app bar');
        },
    };
}
