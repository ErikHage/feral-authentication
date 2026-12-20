import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// A user's access: the applications they may log in to, and their roles in
// each. Each change is one item, and repeating it changes nothing

const auth = token => ({
    headers: {
        'x-feral-auth-token': token,
    },
});

// { userId, applications: [{ applicationId, applicationName, roles: [{ roleId, name, description }] }] }
async function fetchAccess(token, userId) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/${userId}/access`, auth(token));
    return response.data;
}

// The logged-in user's own access, which any user may read
async function fetchCurrentAccess(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/current/access`, auth(token));
    return response.data;
}

// The same access, from the application's side, in username order:
// [{ userId, username, firstName, lastName, isSuspended, roles: [{ roleId, name, description }] }]
async function fetchUsersOfApplication(token, applicationId) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/users`, auth(token));
    return response.data;
}

async function grantApplication(token, userId, applicationId) {
    await axios.put(`${feralAuthenticationServiceUrl.v0}/users/${userId}/applications/${applicationId}`, {}, auth(token));
}

// The user's roles in the application go with it
async function removeApplication(token, userId, applicationId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/users/${userId}/applications/${applicationId}`, auth(token));
}

async function grantRole(token, userId, roleId) {
    await axios.put(`${feralAuthenticationServiceUrl.v0}/users/${userId}/roles/${roleId}`, {}, auth(token));
}

async function removeRole(token, userId, roleId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/users/${userId}/roles/${roleId}`, auth(token));
}

export default {
    fetchAccess,
    fetchCurrentAccess,
    fetchUsersOfApplication,
    grantApplication,
    removeApplication,
    grantRole,
    removeRole,
};
