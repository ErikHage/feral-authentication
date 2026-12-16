import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// A role belongs to one application, and is made under it

const auth = token => ({
    headers: {
        'x-feral-auth-token': token,
    },
});

async function fetchRolesOfApplication(token, applicationId) {
    const response = await axios.get(
        `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/roles`, auth(token));
    return response.data;
}

async function addRole(token, applicationId, { name, description }) {
    const response = await axios.post(
        `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/roles`,
        { name, description },
        auth(token));
    return response.data;
}

async function updateRole(token, { roleId, name, description }) {
    const response = await axios.put(
        `${feralAuthenticationServiceUrl.v0}/roles/${roleId}`, { name, description }, auth(token));
    return response.data;
}

async function deleteRole(token, roleId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/roles/${roleId}`, auth(token));
}

export default {
    fetchRolesOfApplication,
    addRole,
    updateRole,
    deleteRole,
};
