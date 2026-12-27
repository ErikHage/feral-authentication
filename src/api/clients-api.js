import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// The applications that may call an application as themselves, and their
// roles in it. Each change is one item, and repeating it changes nothing

const auth = token => ({
    headers: {
        'x-feral-auth-token': token,
    },
});

const clientsUrl = applicationId => `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/clients`;

// In name order: [{ clientId, clientName, roles: [{ roleId, name, description }] }]
async function fetchClientsOfApplication(token, applicationId) {
    const response = await axios.get(clientsUrl(applicationId), auth(token));
    return response.data;
}

async function addClient(token, applicationId, clientId) {
    await axios.put(`${clientsUrl(applicationId)}/${clientId}`, {}, auth(token));
}

// The client's roles in the application go with it
async function removeClient(token, applicationId, clientId) {
    await axios.delete(`${clientsUrl(applicationId)}/${clientId}`, auth(token));
}

async function grantRole(token, applicationId, clientId, roleId) {
    await axios.put(`${clientsUrl(applicationId)}/${clientId}/roles/${roleId}`, {}, auth(token));
}

async function removeRole(token, applicationId, clientId, roleId) {
    await axios.delete(`${clientsUrl(applicationId)}/${clientId}/roles/${roleId}`, auth(token));
}

export default {
    fetchClientsOfApplication,
    addClient,
    removeClient,
    grantRole,
    removeRole,
};
