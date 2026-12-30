# UI tests

Playwright tests that drive the app in a real browser, against a running app and a running feral-authentication-service. Specs read as prose: they call page objects with `"name: value"` strings, and drivers underneath own every locator and assertion.

## Run

```bash
./start-feral-authentication.sh   # the suite never starts anything itself; the service needs MySQL
npm run test:ui
./stop-feral-authentication.sh
```

The suite logs in as `feral-test-admin`, a local-only admin that the service's `scripts/init-test-data.sql` seeds. Copy `spec/helpers/ui/.env.ui.example` to `spec/helpers/ui/.env.ui` (gitignored), and fill in `UI_ADMIN_PASSWORD`. The user needs access to Feral Authentication and its `admin` role. Never use a real user's account: one that also exists on the live service would let a misdirected run log in there.

Any value can also be set from the shell, which wins over the file:
- `UI_APP_URL` (default `http://localhost:5173/auth/`)
- `UI_AUTH_SERVICE_URL` (default `http://localhost:8003/api/feral-authentication-service/v0`)
- `UI_APPLICATION_ID` (default: the app's own `VITE_APPLICATION_ID`, Feral Authentication's id)

A preflight runs before any test. It checks that the service answers, that the admin can log in and list users, that the app answers, and that the page sees the service's answers (a CORS refusal hides them). If any of that fails, it stops with a message naming the fix.

## Safety: local services only

The suite adds users, keys, applications, roles and permissions, and grants users the `admin` role. It must never run against the live service. Logging in as a local-only admin means a stray run fails at login, and three guards stop it before then:

1. **Local URLs only.** `setup/config.js` refuses a `UI_APP_URL` or `UI_AUTH_SERVICE_URL` whose host isn't `localhost`, `127.0.0.1` or `[::1]`.
2. **The preflight checks where the app logs in.** The app in the browser calls whichever service it was built with, not `UI_AUTH_SERVICE_URL`. A production build (`vite build`, `vite preview`, `npm run serve`) reads `.env.production`, which names the live service. So the preflight logs in through the page, as a user who doesn't exist, and stops the run unless the request went to `UI_AUTH_SERVICE_URL`.
3. **Every browser context reaches only the local app and service.** `support/network-guard.js` aborts any other request before it leaves the machine, and fails the test that made it, naming the request. Google Fonts requests are answered empty, and routes a driver sets on a page (the stand-in for a made-up application) take precedence. `ui-test.js` applies the guard to each test's context and to `anotherDevice`.

Run the suite against the dev server, as `./start-feral-authentication.sh` starts it. The guards were added after a run against `vite preview` wrote test data to the live service (see the security-updates changelog, 2026-10-20).

Failures save a screenshot and a trace under `test-results/`. Open a trace with `npx playwright show-trace <path>/trace.zip`, or open the HTML report with `npx playwright show-report`.

A failure's trace and its `error-context.md` can hold any password typed in the test, the admin's included: they record the page's fields as they were. Both folders are gitignored and kept out of the Docker build context (`.dockerignore`), so they stay on this machine. Don't share them; share a screenshot instead, which shows a password as dots.

## Layers

```
spec/ui/**/*.spec.js             what the app should do, in "name: value" strings
   |
helpers/ui/ui-test.js            the one import: Playwright's test, with a fixture per page object
   |
helpers/ui/pages/*-page.js       a page and the actions on it; parses the strings and delegates
helpers/ui/components/*.js       reusable parts of a page, exposed as page properties
   |
helpers/ui/drivers/*-driver.js   locators and every assertion, as typed methods
   |
helpers/ui/drivers/assertions.js the only importer of expect
```

- `helpers/ui/world.js` holds what a spec has named, shared by every page object in a test, and the drivers.
- `helpers/ui/params.js` holds shared parameter declarations.
- `helpers/ui/setup/` holds the config and the preflight.
- `helpers/ui/support/service-client.js` is the only place that calls `fetch`. The preflight uses it, and so does cleanup, which deletes what a test added.
- `helpers/ui/support/network-guard.js` keeps each browser context to the local app and service (see Safety, above).
- Steps are parsed with [`@feral-auth/ts-simple-dsl`](https://github.com/ErikHage/ts-simple-dsl).

**Every page has `open`, `reload` and `checkIsShown`.** `pages/routed-page.js` supplies them, along with the three components every page has:
- `appBar`: Logout, and `checkOffersOnlyTheThemeMenu` for a visitor;
- `breadcrumbs`: the trail in the toolbar, section then page (`goToSection`, `checkLeadsToPage`), Applications then an application on its details (`goToApplications`, `checkLeadsToApplication`), and the last crumb alone on a phone (`checkShowsOnlyPage`). Vuetify disables the last crumb, so only the crumbs before it can be followed;
- `nav`: the side drawer, with a `goTo…` step for each page, the rail steps (`collapseToRail`, `expand`, `checkIsRail`, `checkIsExpanded`), and `checkIsAbsent` for a visitor. The User group's Applications link is "My Applications" (`goToMyApplications`), so that the admin's Applications (`goToApplications`) has a name of its own.

`/admin` and `/dashboard` have no page of their own: each opens its first page, so `usersAdminPage.openArea()` and `applicationPickerPage.openArea()` go to them.

`drivers/routed-page-driver.js` checks a page by its URL and by something only that page shows. A page with nothing else to do yet gets a page object of only those steps and components, over a plain routed driver in `drivers/drivers.js`. It gets its own driver file once it has steps of its own, as every page now has.

**Logging in is a step.** `loginPage.logIn('user: admin')` logs in as the account in `.env.ui`. `admin` is a reserved name; any other is a user the test added. Add `'password: wrong'` to log in with a wrong password. A user who changes their password with `profilePage.changePassword` logs in with the new one from then on. Only a user the test added does that: the admin's password is never changed. Nothing is restored from a saved session: the app keeps "logged in" only in memory, so any page load goes through the login page. Each test logs in for itself.

**What a test adds is made up, and deleted afterwards.**
- `usersAdminPage.addUser('user: bob')` adds a user through the page, with details unique to the run (the username is `ui-bob-<random>`).
- `applicationsAdminPage.addApplication('application: game', 'key: signing', 'algorithm: RS256')` adds an application named `ui-game-<random>`, with its first key pair, named `ui-signing-<random>`, signing with RS256 or EdDSA. The algorithm is required, so a test says which kind of key it depends on. The application's URL is made up (`https://ui-game-<random>.example.test/`). The applications page and authorize page drivers answer for it, so the browser can land there. Add `'redirect: callback'` to give it a redirect URI, `https://ui-game-<random>.example.test/callback`, which turns sign-in with PKCE on.
- `applicationDetailsPage.generateKey('key: second', 'algorithm: EdDSA')` generates another key pair for the application whose details are shown, on its Keys tab, named `ui-second-<random>`.
- `applicationDetailsPage.generateKeyLasting('key: soon', 'algorithm: EdDSA', 'lasts: 10 days')` does the same with an expiration that far off, in the browser's time zone. `lasts` takes `<n> days`, or `<n> seconds`, at most 10, for a key a test waits out with `waitForKeyToExpire('key: soon')`. That waits until the expiration has passed and reloads the page, which judges expiry by when it loaded.
- `applicationDetailsPage.generateExpiredKey('key: old', 'algorithm: RS256')` gives a key that has expired, for the pages' Expired mark. The service refuses an expiration that has passed, so the key lasts 3 seconds, and the step waits that out. It's a step of its own, so a test says out loud that its key has expired.
- `applicationDetailsPage.addClientSecret('secret: main')` adds a client secret to the application whose details are shown, on its Config tab, named `ui-main-<random>`, and leaves open the dialog that shows it. The world remembers the secret itself, which the page never shows again. So `checkClientReadsDirectory('client: game', 'secret: main')` can play the application: it gets a token of its own, and reads the user directory.
- `applicationDetailsPage.addRole('application: game', 'role: player')` adds a role to the application whose details are shown, named `ui_player_<random>`. A role name is lower case letters, digits and underscores, so the alias must be too.
- `applicationDetailsPage.addPermission('application: game', 'permission: play')` adds a permission to the application whose details are shown, named `ui_play:things_<random>`: an action and a resource. The alias starts the action, so it must be written as a role name is.

The world remembers each one under its alias, so later steps can name it. When the test ends, pass or fail, the world deletes everything it named, newest first, over the API, as the admin. Deleting a user, role or application deletes its grants with it, so nothing a test granted stays behind, even a grant to the admin. Deleting a role or a permission takes the permission off the role. A role or a permission goes before its application, which the service refuses to delete while it has either: it was added later, so newest first does that. The service has no list of every permission, so cleanup reads each application's to find one. Cleanup finds an application by its URL, which no test changes, so one a test renamed is still found. Key pairs and client secrets are named but not cleaned up: each belongs to an application the test added, and the service deletes them with it, along with its access as a client. A spec never cleans up for itself.

The audit events of what a test added stay when it is deleted. So the preflight, and a teardown after the last test, delete every audit event of the `ui` fixtures through the service's `DELETE /test-cleanup/audit-events?prefix=ui`. The service has that route only when its `.env` sets `ENABLE_TEST_CLEANUP=true` and `DEPLOYMENT_ENVIRONMENT=dev`. Without it the preflight stops the run, and a failed teardown fails it.

Anything a failed cleanup leaves behind has a `ui-` name:

```sql
SELECT key_id, key_name, date_created FROM key_pairs WHERE key_name LIKE 'ui-%';
SELECT application_id, application_name, date_created FROM applications WHERE application_name LIKE 'ui-%';
SELECT role_id, application_id, role_name FROM roles WHERE role_name LIKE 'ui\_%';
SELECT permission_id, application_id, permission_name FROM permissions WHERE permission_name LIKE 'ui\_%';
SELECT user_id, username, date_created FROM users WHERE username LIKE 'ui-%';
```

Leftovers, and the other suites' seeded users, push a list past its first page of 10 rows, and the
service lists in no fixed order. So a step that adds a row waits until that row is listed before
it returns: until then, the list's reload is still to come, and can move any row onto another
page from under the next click.

Steps that only use a role or an application can name existing ones: `'application: Feral Authentication'` (its listed name), and a role by its name with the application it belongs to, `'role: admin', 'application: Feral Authentication'`.

**Every login goes through Feral Authentication.** A user the test adds can log in only once they have access to it, so a test that logs in as one grants it first (`authorizationAdminPage.grantApplication('user: bob', 'application: Feral Authentication')`). Granting a user any other application grants Feral Authentication too, when they lack it.

**Signing in with PKCE: the driver plays the application.** `authorizePage.openFor('application: game', 'redirect: registered')` makes a verifier, its challenge and a state, and opens `/authorize` as the application would send its user there. `'redirect: other'` asks for a redirect URI the application didn't register. The world keeps the request, verifier included, so `authorizePage.checkSentToApplicationWithCode('application: game')` can check the state that comes back, and redeem the code at the service's `/token`. It then ends the session the token is for, so none is left behind. The authorize page has no app bar or drawer of its own, so its page object has no `open` or shell components.

**Changes on the authorization page save at once.** Each one reloads the user's access, and the driver waits for that reload (`drivers/service-calls.js`), so the next step doesn't act under it. A check opens the page afresh, by its URL, so it reads what the service holds.

**Switching users: wait for the logout.** After `appBar.logOut()`, check `loginPage.checkIsShown()` before logging in as someone else: logging out has finished once the login page shows. Logging out clears the app's stores, so the next user starts from nothing, without a reload.

**Another device.** A test that needs the same user logged in twice asks for `anotherDevice`: a second browser context with its own `loginPage` and `applicationPickerPage`. It shares the test's names, so `anotherDevice.loginPage.logIn('user: bob')` logs in as the same bob.

**Checking that something is absent.** A page that shows nothing looks the same before its data arrives as after. A driver checking for absence first waits for the service call that would have filled the page to be answered (`drivers/service-calls.js` records the app's calls from the start of each test), then reads the page once.

The admin tables show 10 rows a page, in no particular order, so their drivers switch to showing all rows first (`drivers/data-table.js`). Selects that list many options render only those in view, so a driver opens one and scrolls its menu until the option is there. Typing would bring it into view too, but it selects every option that matches on the way. An autocomplete narrows as you type and selects nothing until an option is clicked, so a driver types into one instead (Grant an application, on the authorization page).

**Navigation is checked at the destination.** A step that clicks (`loginPage.logIn(...)`) asserts nothing about where it leads. The next step checks that, by URL and heading (`applicationPickerPage.checkIsShown()`).

**Known-wrong behaviour is pinned, not skipped.** A `// DocumentsCurrentBehavior:` comment above the test says what happens today and what should happen. The test title and the step name the intent. The driver method names today's behaviour, so it's the one thing a fix renames. Every pin also gets a row in the project's pinned-behaviour backlog.

## Rules

1. **Specs are prose.** A spec's only import is `ui-test`. Its steps take `"name: value"` strings and nothing else.
2. **Assertions and locators live in the drivers.** Page and component objects have neither.
3. **Only `drivers/assertions.js` imports `expect`. Only `support/service-client.js` calls `fetch`.** The browser makes the app's own calls.
4. **Nothing imports from `src/`.** A driver re-states any rule it checks. That way a change in the app breaks a test instead of silently agreeing with it.
5. **The database is shared and never reset.** A test names what it creates uniquely, and never relies on another test's data. Tests run one at a time by default, but must also pass with `--workers` above 1.

## Adding a test

1. Write the spec first, in the steps you wish existed: `await loginPage.logIn('user: admin')`.
2. Add the step to the page or component object. Declare its parameters with `parseDslArgs` (use `parseDslArgs(args, {})` for none), then delegate to the driver.
3. Add the driver method, with its locators and assertions. A new kind of check becomes a primitive in `assertions.js`.
4. For a new page, add a driver in `drivers/drivers.js` and a fixture in `ui-test.js`. For a new component, add a driver too, and expose the component as a property of each page that contains it.
5. Run it. A misspelled parameter fails only at runtime.
6. Check the layering:
   ```bash
   grep -rnE "\bexpect\(|import \{[^}]*\bexpect\b" spec/ui spec/helpers/ui   # assertions.js only
   grep -rn "getBy\|locator(" spec/ui spec/helpers/ui/pages spec/helpers/ui/components  # nothing
   grep -rn "^import" spec/ui                                                 # ui-test only
   grep -rn "fetch(" spec/ui spec/helpers/ui                                  # service-client only
   ```
