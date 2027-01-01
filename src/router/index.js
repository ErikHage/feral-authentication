import { createRouter, createWebHistory } from 'vue-router';

import { useAuthenticationStore } from '@/store';
import { views } from "@/utils/constants";
import { FIRST_PAGE } from "@/utils/redirects";

import DashboardPage from "@/views/DashboardPage.vue";
import LoginPage from "@/views/LoginPage.vue";
import UserProfile from "@/views/dashboard/UserProfile.vue";
import ApplicationPicker from "@/views/dashboard/ApplicationPicker.vue";

import ActiveSessions from "@/views/dashboard/ActiveSessions.vue";
import AdminPage from "@/views/AdminPage.vue";
import UsersAdmin from "@/views/admin/UsersAdmin.vue";
import UserDetails from "@/views/admin/UserDetails.vue";
import AuthorizationAdmin from "@/views/admin/AuthorizationAdmin.vue";
import KeysAdmin from "@/views/admin/KeysAdmin.vue";
import KeyDetails from "@/views/admin/KeyDetails.vue";
import ApplicationsAdmin from "@/views/admin/ApplicationsAdmin.vue";
import UserSessions from "@/views/admin/UserSessions.vue";
import ApplicationDetails from "@/views/admin/ApplicationDetails.vue";
import AuditLog from "@/views/admin/AuditLog.vue";
import NotFoundPage from "@/views/NotFoundPage.vue";
import AuthorizePage from "@/views/AuthorizePage.vue";
import ChangePasswordPage from "@/views/ChangePasswordPage.vue";

const routes = [
    {
        path: views.home.path,
        name: views.home.name,
        // The dashboard's first page; the guard sends a visitor to log in first
        redirect: { name: views.dashboard.name },
    },
    {
        path: views.login.path,
        name: views.login.name,
        component: LoginPage,
        meta: {
            requiresAuthenticated: false,
        },
    },
    {
        path: views.dashboard.path,
        name: views.dashboard.name,
        component: DashboardPage,
        // On its own the dashboard is an empty parent, so open its first page
        redirect: { name: 'ApplicationPicker' },
        meta: {
            requiresAuthenticated: true,
        },
        children: [
            {
                path: 'applications',
                name: 'ApplicationPicker',
                component: ApplicationPicker,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'profile',
                name: 'UserProfile',
                component: UserProfile,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'sessions',
                name: 'ActiveSessions',
                component: ActiveSessions,
                meta: {
                    requiresAuthenticated: true,
                },
            },
        ],
    },
    {
        path: views.admin.path,
        name: views.admin.name,
        component: AdminPage,
        // As the dashboard does
        redirect: { name: 'UsersAdmin' },
        meta: {
            requiresAuthenticated: true,
        },
        children: [
            {
                path: 'users',
                name: 'UsersAdmin',
                component: UsersAdmin,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                // One user: who they are, their names to edit, and the ways to their access and sessions
                path: 'users/:userId',
                name: 'UserDetails',
                component: UserDetails,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                // One user's sessions, and the sign-ins they renew
                path: 'users/:userId/sessions',
                name: 'UserSessions',
                component: UserSessions,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                // The user whose access is shown, once one is chosen
                path: 'authorization/:userId?',
                name: 'AuthorizationAdmin',
                component: AuthorizationAdmin,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'keys',
                name: 'KeysAdmin',
                component: KeysAdmin,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'keys/:keyId',
                name: 'KeyDetails',
                component: KeyDetails,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'applications',
                name: 'ApplicationsAdmin',
                component: ApplicationsAdmin,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                path: 'applications/:id',
                name: 'ApplicationDetails',
                component: ApplicationDetails,
                meta: {
                    requiresAuthenticated: true,
                },
            },
            {
                // Its filters are in the query string
                path: 'audit-log',
                name: 'AuditLog',
                component: AuditLog,
                meta: {
                    requiresAuthenticated: true,
                },
            },
        ],
    },
    {
        path: views.authorize.path,
        name: views.authorize.name,
        component: AuthorizePage,
        meta: {
            requiresAuthenticated: true,
            // A stop on the way back to another application, so not in the
            // portal's own shell
            inAppShell: false,
        },
    },
    {
        path: views.changePassword.path,
        name: views.changePassword.name,
        component: ChangePasswordPage,
        meta: {
            requiresAuthenticated: true,
            // Nothing else of the portal is theirs until they choose one
            inAppShell: false,
        },
    },
    {
        path: views.notFound.path,
        name: views.notFound.name,
        component: NotFoundPage,
        meta: {
            requiresAuthenticated: false,
        },
    },
];

const router = createRouter({
    history: createWebHistory('/auth'),
    routes
});

router.beforeEach(async (to /*, from */) => {
    const user = useAuthenticationStore();
    const requiresAuthenticated = to.matched.some(record => record.meta.requiresAuthenticated);
    // todo required roles in meta too

    if (requiresAuthenticated && to.name !== views.login.name) { // ❗️ Avoid an infinite redirect
        await user.restoreSession();

        if (!user.isAuthenticated) {
            console.log('sending you back to Login');
            return { name: views.login.name, query: { redirect: to.fullPath } };
        }

        // An admin set their password and asked for a new one: that first, then on to
        // where they were going, an application's sign-in too
        const changingPassword = to.name === views.changePassword.name;
        if (user.mustChangePassword && !changingPassword) {
            return { name: views.changePassword.name, query: { redirect: to.fullPath } };
        }
        // Anyone else changes theirs on their Profile
        if (!user.mustChangePassword && changingPassword) {
            return FIRST_PAGE;
        }
    }
});

export default router;
