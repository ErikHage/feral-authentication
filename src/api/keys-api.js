import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// A datetime-local value (e.g. 2026-12-01T10:00) is local time; the service stores UTC
function convertToUTC(localDatetime) {
    return new Date(localDatetime).toISOString();
}

async function fetchKeys(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/keys`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return response.data;
}

// One key pair, with its public key; 404 for an id the service doesn't have
async function fetchKey(token, keyId) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/keys/${encodeURIComponent(keyId)}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return response.data;
}

async function generateKey(token, keyName, expiration, algorithm) {
    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/keys/generate`, {
        keyName,
        expiration: convertToUTC(expiration),
        algorithm,
    }, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

export default {
    fetchKeys,
    fetchKey,
    generateKey,
};