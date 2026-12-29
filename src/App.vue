<template>
  <!-- On the pages that need someone logged in, the app runs in FrAppShell:
       the side drawer, the toolbar with the command palette, the theme menu
       and the user's menu, and the app's toasts -->
  <fr-app-shell
      v-if="isLoggedInPage"
      title="Feral"
      subtitle="Authentication"
      storage-prefix="feral-authentication"
      :sections="sections"
      :active-view="activeView"
  >
    <!-- The page's place, as the component playground shows it: its
         section, then the page, then an application on its details; the
         last crumb alone on a small screen -->
    <template #toolbar-start>
      <fr-breadcrumbs
          :items="crumbs"
      />
    </template>
    <template #toolbar>
      <fr-app-user-menu :name="username">
        <fr-list-item title="Logout" icon="mdi-logout" @click="logoutUser"/>
      </fr-app-user-menu>
    </template>
    <router-view/>
  </fr-app-shell>

  <!-- Elsewhere (the login page, a page not found, signing in to another
       application), FrAppFrame: the same bar
       with the app's name and the theme menu, and the toasts. It keeps the
       theme under FrAppShell's prefix, so both frames show the one picked -->
  <fr-app-frame v-else title="Feral" subtitle="Authentication" storage-prefix="feral-authentication">
    <router-view/>
  </fr-app-frame>
</template>

<script>
import { nextTick } from "vue";
import { mapActions, mapState } from "pinia";
import { FrAppFrame, FrAppShell, FrAppUserMenu, FrBreadcrumbs, FrListItem } from "@feral-auth/vue-components";
import { useApplicationsStore, useAuthenticationStore, useKeysStore, useUsersStore } from "@/store";
import { notify } from "@/store/notifications";
import { activeViewFor, crumbsFor, sections } from "@/utils/navigation";
import { listQueries } from "@/utils/list-filters";

export default {
  name: 'App',

  components: { FrAppFrame, FrAppShell, FrAppUserMenu, FrBreadcrumbs, FrListItem },

  data: () => ({
    sections,
  }),

  computed: {
    // The frame follows the route, not the store: the guard lets only
    // someone logged in reach these pages. Switching frames remounts the
    // page, so following the store would remount a dashboard page as it logs
    // out (loading it again with no token), and the login page as it logs in.
    // A page that needs a login but isn't the portal's own, such as the stop
    // on the way back to another application, says so with inAppShell: false
    isLoggedInPage() {
      return this.$route.matched.some(record => record.meta.requiresAuthenticated)
          && !this.$route.matched.some(record => record.meta.inAppShell === false);
    },

    ...mapState(useAuthenticationStore, [
      'actor',
    ]),

    ...mapState(useApplicationsStore, [
      'selectedApplication',
    ]),

    ...mapState(useKeysStore, [
      'keyDetails',
    ]),

    ...mapState(useUsersStore, [
      'userDetails',
    ]),

    activeView() {
      return activeViewFor(this.$route.path);
    },

    // Below the shell's small-screen breakpoint, the toolbar has room for
    // the last crumb alone
    crumbs() {
      const application = this.selectedApplication?.applicationDetails;
      const named = [
        application && { list: 'ApplicationsAdmin', id: application.applicationId, title: application.applicationName },
        this.keyDetails && { list: 'KeysAdmin', id: this.keyDetails.keyId, title: this.keyDetails.keyName },
        this.userDetails && { list: 'UsersAdmin', id: this.userDetails.userId, title: this.userDetails.username },
      ];
      return crumbsFor(this.$route.path, named, this.$vuetify.display.smAndDown, listQueries);
    },

    username() {
      return this.actor?.username ?? '';
    },
  },

  methods: {
    ...mapActions(useAuthenticationStore, [
      'logout',
    ]),

    async logoutUser() {
      const warning = await this.logout();
      await this.$router.push('/login');
      if (warning) {
        // Once the logged-out frame has replaced FrAppShell, whose toasts go with it
        await nextTick();
        notify('warning', warning);
      }
    },
  },
}
</script>
