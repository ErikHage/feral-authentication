import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// A permission belongs to one application, is made under it, and is held
// by that application's roles

const auth = token => ({
    headers: {
        'x-feral-auth-token': token,
    },
});

async function fetchPermissionsOfApplication(token, applicationId) {
    const response = await axios.get(
        `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/permissions`, auth(token));
    return response.data;
}

async function addPermission(token, applicationId, { name, description }) {
    const response = await axios.post(
        `${feralAuthenticationServiceUrl.v0}/applications/${applicationId}/permissions`,
        { name, description },
        auth(token));
    return response.data;
}

// A permission's name never changes, only its description
async function updatePermission(token, { permissionId, description }) {
    const response = await axios.patch(
        `${feralAuthenticationServiceUrl.v0}/permissions/${permissionId}`, { description }, auth(token));
    return response.data;
}

async function deletePermission(token, permissionId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/permissions/${permissionId}`, auth(token));
}

async function addPermissionToRole(token, roleId, permissionId) {
    await axios.put(
        `${feralAuthenticationServiceUrl.v0}/roles/${roleId}/permissions/${permissionId}`, null, auth(token));
}

async function removePermissionFromRole(token, roleId, permissionId) {
    await axios.delete(
        `${feralAuthenticationServiceUrl.v0}/roles/${roleId}/permissions/${permissionId}`, auth(token));
}

export default {
    fetchPermissionsOfApplication,
    addPermission,
    updatePermission,
    deletePermission,
    addPermissionToRole,
    removePermissionFromRole,
};
