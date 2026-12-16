import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

async function fetchApplications(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/applications`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return response.data;
}

// An empty field means no redirect URI, which keeps sign-in with PKCE off.
// The service matches the URI exactly, so stray spaces would make it unusable
function redirectUriToSend(redirectUri) {
    const trimmed = redirectUri?.trim();
    return trimmed === '' ? null : trimmed;
}

async function createApplication(token, { applicationName, applicationUrl, keyPairId, redirectUri }) {
    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/applications`, {
        applicationName, applicationUrl, keyPairId, redirectUri: redirectUriToSend(redirectUri) ?? null,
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
