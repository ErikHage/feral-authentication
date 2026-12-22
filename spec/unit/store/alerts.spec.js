import { failureMessage } from '@/store/alerts';
import { httpError, noAnswer, refused, tooManyRequests } from '../../helpers/http-errors';

describe('failureMessage', () => {
    it.each([
        [401, 'your session has expired; log in again'],
        [403, "you don't have permission"],
        [404, "it wasn't found"],
        [409, 'it already exists'],
        [400, 'the service refused it (400)'],
        [500, 'the service failed (500)'],
        [503, 'the service failed (503)'],
    ])('explains a %i', (status, reason) => {
        expect(failureMessage(httpError(status), "Couldn't add the role")).toBe(`Couldn't add the role: ${reason}`);
    });

    describe('refused (400)', () => {
        it('says what the service says was wrong', () => {
            expect(failureMessage(refused('keyName is required'), "Couldn't add the key"))
                .toBe("Couldn't add the key: keyName is required");
        });

        it("says it ahead of the caller's reason, which can only guess", () => {
            const message = failureMessage(refused('applicationUrl must not start or end with a space'),
                "Couldn't save the application", { 400: 'the redirect URI must be a full https URL' });

            expect(message).toBe("Couldn't save the application: applicationUrl must not start or end with a space");
        });

        it.each([
            ['The current password is wrong', 'the current password is wrong'],
            ['The body must be a JSON object.', 'the body must be a JSON object'],
            ['URL is wrong', 'URL is wrong'],
        ])('reads on after the colon: %j', (said, reason) => {
            expect(failureMessage(refused(said), "Couldn't change the password")).toBe(`Couldn't change the password: ${reason}`);
        });

        it.each([
            ['an older service', 'Something went wrong!'],
            ['an empty message', '  '],
            ['no message', undefined],
        ])("falls back to the caller's reason, then the status, for %s", (_case, said) => {
            expect(failureMessage(refused(said), "Couldn't add the role", { 400: 'a role name is lower case' }))
                .toBe("Couldn't add the role: a role name is lower case");
            expect(failureMessage(refused(said), "Couldn't add the role")).toBe("Couldn't add the role: the service refused it (400)");
        });

        it('leaves every other status to its reason, whatever the body says', () => {
            const conflict = Object.assign(httpError(409), { response: { status: 409, data: { errors: [{ message: 'Duplicate entry' }] } } });

            expect(failureMessage(conflict, "Couldn't add the role")).toBe("Couldn't add the role: it already exists");
        });
    });

    it("says when the service didn't answer", () => {
        expect(failureMessage(noAnswer(), "Couldn't load the roles")).toBe("Couldn't load the roles: the service didn't answer");
    });

    it("finds the service's answer in an error that wraps it", () => {
        const err = new Error('Error logging in', { cause: httpError(403) });

        expect(failureMessage(err, "Couldn't open the application")).toBe("Couldn't open the application: you don't have permission");
    });

    it('takes a reason for a status from the caller', () => {
        const message = failureMessage(httpError(401), "Couldn't log in", { 401: 'the username or password is wrong' });

        expect(message).toBe("Couldn't log in: the username or password is wrong");
    });

    describe('past a rate limit (429)', () => {
        it.each([
            ['720', 'Try again in 12 minutes'],
            // Rounded up: "0 minutes" would be wrong
            ['61', 'Try again in 2 minutes'],
            ['60', 'Try again in 1 minute'],
            ['5', 'Try again in 1 minute'],
        ])('says when to try again, from a Retry-After of %s seconds', (retryAfter, when) => {
            expect(failureMessage(tooManyRequests(retryAfter), "Couldn't log in"))
                .toBe(`Couldn't log in: too many attempts. ${when}`);
        });

        // A cross-origin page sees it only when the service exposes it
        it.each([undefined, '', 'soon', '0'])('says to try later without a usable Retry-After (%j)', (retryAfter) => {
            expect(failureMessage(tooManyRequests(retryAfter), "Couldn't log in"))
                .toBe("Couldn't log in: too many attempts. Try again later");
        });
    });

    it("says only what failed when it wasn't the service", () => {
        expect(failureMessage(new TypeError('x is undefined'), "Couldn't load the user")).toBe("Couldn't load the user");
    });
});
