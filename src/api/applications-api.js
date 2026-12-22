import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";
import { toUtc } from "@/utils/dates";
import { sentFilters } from "@/utils/list-filters";

// Every application, or with a search only those it matches. An empty search isn't sent
async function fetchApplications(token, filters = {}) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/applications`, {
        headers: {
            'x-feral-auth-token': token,
        },
        params: sentFilters(filters),
    });

    return response.data;
}

// An empty field means no redirect URI, which keeps sign-in with PKCE off.
// The service matches the URI exactly, so stray spaces would make it unusable
function redirectUriToSend(redirectUri) {
    const trimmed = redirectUri?.trim();
    return trimmed === '' ? null : trimmed;
}

// With its first key pair, which the service makes with it; `expiration` as a datetime-local field gives it
async function createApplication(token, {
    applicationName, applicationUrl, redirectUri, keyName, algorithm, expiration,
}) {
    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/applications`, {
        applicationName, applicationUrl, redirectUri: redirectUriToSend(redirectUri) ?? null,
        keyName, algorithm, expiration: toUtc(expiration),
    }, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

// Only the fields an application's details page edits: its key pair changes
// by rotation. With no redirectUri at all, the service keeps the stored one
async function updateApplication(token, { applicationId, applicationName, applicationUrl, redirectUri }) {
    const response = await axios.put(`${feralAuthenticationServiceUrl.v0}/applications/${applicationId}`, {
        applicationName, applicationUrl, redirectUri: redirectUriToSend(redirectUri),
    }, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

async function rotateAuthenticationKey(token, applicationId, newKeyId) {
    await axios.post(`${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/rotate-key`, {
        newKeyId,
    }, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

async function fetchApplicationsForUser(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/current/applications`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return response.data;
}

export default {
    fetchApplications,
    createApplication,
    updateApplication,
    rotateAuthenticationKey,

    fetchApplicationsForUser,
};
