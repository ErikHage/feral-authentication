import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// What an application puts in its /authorize link, by the names OAuth gives them
const parameterNames = [
    'response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state',
];

/**
 * Asks the service for an authorization code for the signed-in user, from
 * the query of the application's /authorize link. Resolves to where the
 * browser goes next: back to the application, with a code or an error.
 * Rejects with the HTTP client's error when the service refuses the
 * application itself (400, with an OAuth error in the body), and then there is
 * nowhere safe to send the browser.
 */
async function authorize(token, query) {
    // Only the parameters it takes: a missing one stays missing, and a
    // repeated one goes as it came, for the service to refuse
    const parameters = Object.fromEntries(parameterNames
        .filter(name => query[name] !== undefined)
        .map(name => [name, query[name]]));

    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/authorize`, parameters, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data.redirectUrl;
}

export default {
    authorize,
};
