import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// What an application proves itself with when it calls the service as itself, with no user

const auth = token => ({
    headers: {
        'x-feral-auth-token': token,
    },
});

const secretsUrl = applicationId =>
    `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/client-secrets`;

// Oldest first: [{ secretId, applicationId, name, createdAt, lastUsedAt }], with lastUsedAt null until it is used
async function fetchSecretsOfApplication(token, applicationId) {
    const response = await axios.get(secretsUrl(applicationId), auth(token));
    return response.data;
}

// The one reply with the secret itself, as `secret`
async function addSecret(token, applicationId, name) {
    const response = await axios.post(secretsUrl(applicationId), { name }, auth(token));
    return response.data;
}

async function deleteSecret(token, applicationId, secretId) {
    await axios.delete(`${secretsUrl(applicationId)}/${secretId}`, auth(token));
}

export default {
    fetchSecretsOfApplication,
    addSecret,
    deleteSecret,
};
