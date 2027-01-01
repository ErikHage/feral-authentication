import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";
import { sentFilters } from "@/utils/list-filters";

// The fields the UI shows, as it shows them
function toUser(user) {
    return {
        userId: user.userId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        // An ISO time, or null before the first login
        lastLogin: user.lastLogin,
        isSuspended: user.isSuspended ? "Y" : "N",
        // Set when an admin set the password and asked them to choose their own
        mustChangePassword: user.mustChangePassword === true,
    };
}

// Every user, or with filters only those they match. Filters left empty aren't sent
async function fetchUsers(token, filters = {}) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users`, {
        headers: {
            'x-feral-auth-token': token,
        },
        params: sentFilters(filters),
    });

    return response.data.map(toUser);
}

async function fetchUser(token, userId) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/${userId}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return toUser(response.data);
}

// The logged-in user's own details, which any user may read
async function fetchCurrentUser(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/current`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });

    return toUser(response.data);
}

// Only the names: the rest of a user's details aren't theirs to change
async function updateCurrentUser(token, { firstName, lastName }) {
    const response = await axios.put(`${feralAuthenticationServiceUrl.v0}/users/current`,
        { firstName, lastName },
        {
            headers: {
                'x-feral-auth-token': token,
            },
        });

    return response.data;
}

// The caller's own. The service ends their other sessions, and keeps this one
async function changeOwnPassword(token, { currentPassword, newPassword }) {
    await axios.put(`${feralAuthenticationServiceUrl.v0}/users/current/password`,
        { currentPassword, newPassword },
        {
            headers: {
                'x-feral-auth-token': token,
            },
        });
}

// An admin's, for another user, who may be asked to choose their own at their next sign-in.
// The service ends all of that user's sessions
async function resetPassword(token, userId, password, mustChangePassword) {
    await axios.put(`${feralAuthenticationServiceUrl.v0}/users/${userId}/reset-password`,
        { password, mustChangePassword },
        {
            headers: {
                'x-feral-auth-token': token,
            },
        });
}

async function addUser(token, user) {
    const requestData = {
        userId: user.userId !== '' ? user.userId : undefined,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        password: user.password,
        mustChangePassword: user.mustChangePassword,
    };

    const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/users`,
        requestData,
        {
            headers: {
                'x-feral-auth-token': token,
            },
        });
    return response.data;
}

async function updateUser(token, userData) {
    const requestData = {
        firstName: userData.firstName,
        lastName: userData.lastName,
    };

    const response = await axios.put(`${feralAuthenticationServiceUrl.v0}/users/${userData.userId}`,
        requestData,
        {
            headers: {
                'x-feral-auth-token': token,
            },
        });

    return response.data;
}

async function deleteUser(token, userId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/users/${userId}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

// Signs the user out of every application, until reinstated
async function suspendUser(token, userId) {
    await axios.put(`${feralAuthenticationServiceUrl.v0}/users/${userId}/suspension`, {}, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

async function reinstateUser(token, userId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/users/${userId}/suspension`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

export default {
    fetchUsers,
    fetchUser,
    fetchCurrentUser,
    updateCurrentUser,
    changeOwnPassword,
    resetPassword,
    addUser,
    updateUser,
    deleteUser,
    suspendUser,
    reinstateUser,
};