import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";
import { toUtc } from "@/utils/dates";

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

// A key pair of the application's own; `expiration` as a datetime-local field gives it
async function generateKey(token, applicationId, { keyName, expiration, algorithm }) {
    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/keys/generate`, {
        applicationId,
        keyName,
        expiration: toUtc(expiration),
        algorithm,
    }, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

// Refused with 409 while its application signs with it or was rotated off it
async function deleteKey(token, keyId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/keys/${encodeURIComponent(keyId)}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

export default {
    fetchKeys,
    fetchKey,
    generateKey,
    deleteKey,
};