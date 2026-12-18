import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

async function fetchSessionsForCurrentUser(token) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/sessions/current`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

// One of the logged-in user's own sessions; another user's isn't found
async function deleteSessionById(token, sessionId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/sessions/current/${sessionId}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

// For an admin: any user's sessions
async function fetchSessionsOfUser(token, userId) {
    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/users/${userId}/sessions`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
    return response.data;
}

// For an admin: any session. Ending a sign-in's session ends the sign-in
async function deleteAnySessionById(token, sessionId) {
    await axios.delete(`${feralAuthenticationServiceUrl.v0}/sessions/${sessionId}`, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

export default {
    fetchSessionsForCurrentUser,
    deleteSessionById,
    fetchSessionsOfUser,
    deleteAnySessionById,
};