import axios from "axios";

import { applicationId, feralAuthenticationServiceUrl } from "@/utils/constants";

// The token, and whether an admin asked the user to choose a new password before anything else
async function login(username, password) {
    try {
        const response = await axios.post(`${feralAuthenticationServiceUrl.v0}/login`, {
            username,
            password,
            applicationId,
        });

        return { token: response.data.token, mustChangePassword: response.data.mustChangePassword === true };
    } catch (err) {
        console.log('Error:', err);
        throw new Error('Error logging in', { cause: err });
    }
}

async function logout(token) {
    await axios.post(`${feralAuthenticationServiceUrl.v0}/logout`, {}, {
        headers: {
            'x-feral-auth-token': token,
        },
    });
}

async function verifyToken(token) {
    try {
        await axios.post(`${feralAuthenticationServiceUrl.v0}/tokens/verify`, {}, {
            headers: {
                'x-feral-auth-token': token,
            },
        });
    } catch {
        console.log('token is invalid');
        return false;
    }

    return true;
}

export default {
    login,
    logout,
    verifyToken,
};
