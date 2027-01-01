export const applicationId = import.meta.env.VITE_APPLICATION_ID;

export const feralAuthenticationServiceUrl = {
    v0: import.meta.env.VITE_AUTH_SERVICE_V0_BASE_URL,
};

export const assetBasePath = import.meta.env.VITE_ASSET_BASE_PATH;

export const views = {
    // The app's root: My Applications, by way of the login page for a visitor
    home: {
        name: 'Home',
        path: '/',
    },
    login:  {
        name: 'Login',
        path: '/login',
    },
    dashboard:  {
        name: 'Dashboard',
        path: '/dashboard',
    },
    admin:  {
        name: 'Admin',
        path: '/admin',
    },
    // Where a user whose password an admin set, asking for a new one, must choose it first
    changePassword: {
        name: 'ChangePassword',
        path: '/change-password',
    },
    // Where an application sends its user to sign in with PKCE
    authorize: {
        name: 'Authorize',
        path: '/authorize',
    },
    notFound: {
        name: 'NotFound',
        path: '/:pathMatch(.*)*',
    },
};
