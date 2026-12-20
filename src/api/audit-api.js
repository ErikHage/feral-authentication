import axios from "axios";

import { feralAuthenticationServiceUrl } from "@/utils/constants";

// One page of events, newest first. Filters left empty aren't sent
async function fetchEvents(token, filters, cursor) {
    const params = Object.fromEntries(
        Object.entries({ ...filters, cursor }).filter(([, value]) => value !== undefined && value !== null && value !== ''));

    const response = await axios.get(`${feralAuthenticationServiceUrl.v0}/audit-events`, {
        headers: {
            'x-feral-auth-token': token,
        },
        params,
    });

    return response.data;
}

export default {
    fetchEvents,
};
