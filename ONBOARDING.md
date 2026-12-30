# Onboarding a new application

How to make a new browser application sign its users in through feral, with the OAuth 2.1
authorization code flow and PKCE. Do these steps in order. The service's README
(`feral-authentication-service/README.md`) is the full reference for the API and the flow.

The portal's applications page links to each application's Url, below, with the portal's own URL
added as `iss` (`?iss=https://<host>/auth`). The application starts the sign-in itself from
there. See *Opened from the portal* in section 6.

## What you get

- **In the browser:** an actor token, which the app sends to its own backend in the
  `x-feral-auth-token` header. A token lasts 15 minutes, and the client refreshes it with a
  refresh token, so a sign-in lasts up to 30 days.
- **In the backend:** the token's claims, checked with the application's public keys: who the user
  is (`userId`, `username`), their roles in your application (`roles`), and the permissions
  those roles hold (`permissions`).

## 1. Register the application

Sign in to the feral-authentication app as an admin, and open **Admin**.

1. **Applications → Add Application.**
   - **Name:** what users see on their applications page, and on the sign-in page.
   - **Url:** the application's landing page. It must not start or end with a space.
   - **Redirect URI:** the page that feral sends the browser back to with a code, for example
     `https://theferalrooster.com/apps/my-app/callback`. It must use `https` (or `http` on
     `localhost`), and have no fragment. feral compares it by exact string. Without a redirect
     URI, the application can't use PKCE.
   - **Key Name, Algorithm and Key Expiration:** the application's first key pair, made with it.
     feral signs the application's tokens with it, and its private key never leaves feral. The
     dialog offers a name after the application, `EdDSA`, and an expiration two years on. The
     key belongs to this application alone.
2. Open the application, and copy its **Application Id**. This is the OAuth `client_id`, and the
   id that every part of the application is configured with.
3. **Keys, later,** on the same page's **Keys** tab. Once the key expires, feral can't sign the
   application's tokens, and every sign-in to it fails. The page warns 30 days ahead. Before
   then, **Generate** a key and make it current with its **Make current**. Tokens signed with
   the old key keep verifying for an hour, and after that it can be deleted.
4. **Roles and permissions** (optional), on the same page's **Authorization** tab: add the
   roles that your backend checks, such as `editor`. A role name is lowercase letters, digits
   and `_`, starting with a letter. To check finer grants, add permissions, such as
   `edit:articles`, and choose which ones each role holds. A permission name is an action and a
   resource, each written as a role name is, and it can't be changed once made: your backend
   checks it by name.

Each environment's feral has its own database, and each database makes its own ids. Register
the application in each environment, and keep its id in configuration, per environment, even
where two happen to be the same.

## 2. Give users access

On the application's page, the **Users** tab lists who has it, with their roles there. **Add a
user** gives one access, along with Feral Authentication if they lack it, since every sign-in goes
through it. A user's **Change roles** opens their access on **Admin → Authorization**, where you
give them roles if your backend uses roles. That page works from the user's side: choose a user,
then **Grant an application**.

A user without access can't sign in to the application: feral sends them back with
`access_denied`. Removing their access ends their sign-ins in the application, and suspending a
user ends all their sign-ins: the client's next refresh is refused. Removing a role ends their
sessions, and so does taking a permission off one of their roles or deleting it: the next
refresh gets a token with the new roles and permissions.

**Admin → Users → Sessions** shows a user's sign-ins: the browser and system each came from,
when it started, and when it ends. **End** signs the user out of that one: the client's next
refresh is refused.

## 3. Allow the application's origin, if it needs it

The browser calls feral-authentication-service's `/token` and `/revoke` itself. In production every
application is under `https://theferalrooster.com`, the service's own origin, so nothing is
needed.

An application whose browser code runs on another origin (another domain, subdomain, scheme or
port) needs its origin in the service's `CORS_ORIGINS`. Locally, the service's `.env` allows the
dev servers on ports 5173 and 5174. Without an entry, the browser console says the request was
"blocked by CORS policy".

## 4. Sign the user in, in the browser

Install the client, version `0.2.0` or later. It is public on npm:

```sh
npm install --save-exact @feral-auth/pkce-client
```

Configure it per environment. These are the production values, with your application's id and
redirect URI:

| Option          | Value                                                                    |
| --------------- | ------------------------------------------------------------------------ |
| `applicationId` | the Application Id from step 1                                           |
| `redirectUri`   | the Redirect URI from step 1, character for character                    |
| `authorizeUrl`  | `https://theferalrooster.com/auth/authorize`                             |
| `tokenUrl`      | `https://theferalrooster.com/api/feral-authentication-service/v0/token` |
| `revokeUrl`     | `https://theferalrooster.com/api/feral-authentication-service/v0/revoke` |

Locally, the portal is at `http://localhost:5173/auth` and the service at
`http://localhost:8003/api/feral-authentication-service/v0`.

Take the redirect URI from configuration. Do not build it from `location`: a different string,
even a trailing slash, fails.

```ts
import { createPkceClient, PkceSignOnError } from '@feral-auth/pkce-client';

const pkce = createPkceClient({ applicationId, redirectUri, authorizeUrl, tokenUrl, revokeUrl });

// From a "Sign in" button, or when getAccessToken gives null
await pkce.startSignOn();

// On the callback page, at the redirect URI
try {
  await pkce.completeSignOn(location.search);
  // The client keeps the tokens. Leave the callback page with a replace, not a push
} catch (error) {
  if (error instanceof PkceSignOnError) {
    // Show why, by error.reason, and offer to sign in again
  }
}
```

Before each request to the backend, get the token from the client. Don't keep it yourself:
`getAccessToken` refreshes it when it nears expiry.

```ts
const accessToken = await pkce.getAccessToken();
if (accessToken === null) {
  // Signed out: show the sign-in page
}
// else send it in the x-feral-auth-token header
```

The callback page must be a route of your app, and the web server must serve the app at that
path. `vigilant-harvest-app` is a working example: `src/utils/sign-on.js` and
`src/components/views/CallbackPage.vue`.

| `error.reason`    | Means                                                              | What to show                       |
| ----------------- | ------------------------------------------------------------------ | ---------------------------------- |
| `refused`         | feral sent an OAuth error. `access_denied`: the user has no access | "You don't have access", for that  |
| `unknown_request` | the answer isn't for a sign-on this tab started                    | a button to sign in again          |
| `no_code`         | feral's answer had no code                                         | a button to sign in again          |
| `rejected`        | the code expired or was used                                       | a button to sign in again          |
| `unavailable`     | feral couldn't be reached, or limited the calls from this IP (429) | try again later                    |

`getAccessToken` rejects only with `unavailable`, when the token has expired and feral can't be
reached, or answers 429. The client keeps the tokens, so the next call tries again.

feral limits `/token` and `/revoke` per client IP: 60 and 30 calls in 15 minutes. The client
refreshes about once every 15 minutes per application, however many tabs are open, so a person
never comes near; a loop that calls `getAccessToken` or `signOut` without end does.

## 5. Check the token in the backend

Install the verifier. It is private to the `@feral-auth` npm org, so `npm install` needs an npm
token with read access (locally, `npm login`; in CI and Docker builds, an `.npmrc` that reads
`NPM_TOKEN`):

```sh
npm install --save-exact @feral-auth/token-verifier
```

```ts
import { createVerifier } from '@feral-auth/token-verifier';
import { createAuthMiddleware } from '@feral-auth/token-verifier/express';

const verifier = createVerifier({
  applicationId: process.env.FERAL_APPLICATION_ID, // the Application Id from step 1
  authServiceUrl: process.env.FERAL_AUTH_URL,      // ends /api/feral-authentication-service/v0
});

app.use(createAuthMiddleware({ verifier }));
// req.actor holds the claims: userId, username, roles, permissions, ...
```

The verifier checks signatures locally, with the application's public keys, so it costs no
request per call. It accepts a token until it expires, even after the user signs out. Where a
signed-out user must be refused at once (a password change, deleting data, money), use
`verifyLive`, or the middleware's `live: true`, which asks feral each time. The verifier's
README has the details, and the status to answer each refusal with.

## 6. Expiry and sign-out

- **Expiry:** the client refreshes the access token, which lasts 15 minutes. A refresh token
  that isn't used expires after 14 days, and a sign-in after 30 days, however often it is
  refreshed. Then `getAccessToken` gives `null`: call `startSignOn()` again.
- **Ended sign-ins:** feral ends a sign-in when the user signs out, is suspended, loses access,
  or has their password reset by an admin. It also ends it when the portal session that started
  it ends: the user logs out of the portal on that device, or an admin or the user ends that
  session. A portal session that only expires ends nothing. The next refresh is refused, and `getAccessToken`
  gives `null`. When the backend answers 401 before that, call `signOut()` and sign in again.
- **Sign-out:** call `signOut()`. It forgets the tokens, and asks feral's `/revoke` to end the
  sign-in. The tokens are kept in `localStorage`, so a sign-in survives closing the browser
  until the app signs out.
- **Opened from the portal:** when the page the portal links to finds `iss` equal to the portal's
  URL, call `signOut()`, then `startSignOn()`, even if the app holds a sign-in. The portal sent
  someone, and it may not be whoever the kept sign-in is for: two people on one browser would
  otherwise get each other's sign-in. While the portal session is open, the round trip is
  silent. Ignore any other `iss`, and without one use the kept sign-in, as from a bookmark. This
  is OIDC's third-party initiated login.

## 7. Call feral as the application itself, if it needs to

A backend that needs feral's data with no user signed in, such as the list of users, gets a
token of its own, with the OAuth 2.0 client credentials grant. As an admin:

1. **The application's page → Config → Client secrets → Add.** Copy the secret from the dialog: it
   is shown only once. Keep it in the backend's secrets, per environment, and never in the
   browser app.
2. **Feral Authentication's page → Clients.** Add the application, then **Change roles**, and tick
   the roles it needs. `user_reader` reads the directory of users. A client can't have `admin`.

The backend then posts `grant_type=client_credentials` and `resource` to feral's `/token`, with
HTTP Basic: its Application Id as the username, and the secret as the password. `resource` is
Feral Authentication's Application Id. It sends the token in `x-feral-auth-token`, and asks for
another when it expires, after 15 minutes. The service's README has the replies, and what
`GET /directory/users` gives.

To replace a secret, add a second one, move the backend to it, check its **Last used**, then delete
the first. Deleting a secret stops new tokens; removing the application on the Clients tab also
stops those it has.

## Checklist

- [ ] The application, with its URL, redirect URI and key, in each environment's feral
- [ ] A reminder to replace the key before it expires
- [ ] The application id in the app's and the backend's configuration, per environment
- [ ] Users granted access, and roles if the backend uses them
- [ ] A `CORS_ORIGINS` entry, only if the browser code runs on another origin
- [ ] The callback route, served by the web server at the redirect URI's path
- [ ] The backend verifying `x-feral-auth-token`
- [ ] Every request's token from `getAccessToken`, and `null` handled by signing in again
- [ ] Only if the backend calls feral as itself: a client secret in its secrets, and its roles on the
      Clients tab, in each environment
- [ ] 401 handled by signing out and signing in again, and a sign-out that calls `signOut()`
- [ ] The page the portal links to signs out and signs in again when `iss` is the portal's URL
