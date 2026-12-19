import { createMemoryHistory, createRouter } from 'vue-router';

// A router for components that render links (v-btn and v-list-item with :to).
// Every path goes to an empty page, so a spec can follow a link without
// loading the app's pages
export function linkRouter() {
    return createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    });
}

// A router already at `path`, matched by `pattern` as the app's router would,
// for a page that reads its params from the route and renders links too
export async function routerAt(pattern, path) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: pattern, component: { render: () => null } },
            { path: '/:path(.*)*', component: { render: () => null } },
        ],
    });
    await router.push(path);
    return router;
}
