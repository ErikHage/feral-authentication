<template>
  <fr-page title="Authorization">
    <LoadErrors :messages="[usersLoadError, applicationsLoadError, selectedUserLoadError, accessLoadError]"/>
    <fr-sidebar aside-label="Users" :aside-width="280" sticky>
      <template #aside>
        <fr-card padding="none" title="Users">
          <div class="px-3 pb-2">
            <fr-text-field v-model="filter" label="Filter users" size="small" clearable/>
          </div>
          <fr-list nav aria-label="Users">
            <fr-list-item
                v-for="user in shownUsers"
                :key="user.userId"
                :title="user.username"
                :subtitle="`${user.firstName} ${user.lastName}`"
                :active="user.userId === userId"
                :to="userPath(user.userId)"
            />
            <fr-list-item v-if="shownUsers.length === 0" dimmed title="No user matches"/>
          </fr-list>
        </fr-card>
      </template>

      <fr-card v-if="!userId" title="Choose a user">
        <fr-text>Choose a user to see and change their access: the applications they may log in to,
          and their roles in each.</fr-text>
      </fr-card>

      <fr-stack v-else-if="loaded">
        <fr-card
            role="region"
            :aria-label="`Access of ${selectedUser.details.username}`"
            :title="selectedUser.details.username"
            :subtitle="`${selectedUser.details.firstName} ${selectedUser.details.lastName}`"
        >
          <fr-inline align="end">
            <fr-autocomplete
                v-model="applicationToGrant"
                :options="ungrantedApplications"
                option-label="applicationName"
                option-value="applicationId"
                label="Grant an application"
                return-object
                class="flex-grow-1"
            />
            <fr-btn field-height :disabled="!applicationToGrant" @click="grantChosenApplication">Grant</fr-btn>
          </fr-inline>
          <fr-text v-if="!hasAuthenticationService" variant="caption" muted class="mt-2">
            Every login goes through {{ authenticationService?.applicationName ?? 'this service' }}, so
            granting any application grants it too.
          </fr-text>
        </fr-card>

        <fr-card v-if="access.applications.length === 0" title="No access">
          <fr-text>{{ selectedUser.details.username }} can't log in to any application yet.</fr-text>
        </fr-card>

        <fr-card
            v-for="application in access.applications"
            :key="application.applicationId"
            role="region"
            :aria-label="application.applicationName"
            :title="application.applicationName"
            :subtitle="isAuthenticationService(application) ? 'Every login goes through this application' : undefined"
        >
          <template #header-end>
            <fr-tooltip :text="removeAccessBlockedReason(application)" :disabled="!removeAccessBlockedReason(application)">
              <fr-btn
                  color="danger"
                  variant="text"
                  :disabled="!!removeAccessBlockedReason(application)"
                  @click="askToRemove(application)"
              >Remove access</fr-btn>
            </fr-tooltip>
          </template>
          <fr-stack gap="small">
            <fr-toggle-switch
                v-for="role in rolesOf(application)"
                :key="role.roleId"
                :model-value="holds(application, role)"
                :label="role.name"
                :description="removeRoleBlockedReason(application, role) ?? role.description"
                :disabled="!!removeRoleBlockedReason(application, role)"
                @update:model-value="held => toggleRole(role, held)"
            />
            <fr-text v-if="rolesOf(application).length === 0" muted>
              This application has no roles.
            </fr-text>
          </fr-stack>
        </fr-card>
      </fr-stack>
    </fr-sidebar>

    <fr-confirmation-dialog
        v-model="removeDialog"
        title="Remove access"
        :message="applicationToRemove && `${selectedUser?.details.username} loses access to ${applicationToRemove.applicationName}, and every role in it. Their sessions there end now.`"
        cancel-text="Cancel"
        confirm-text="Remove access"
        confirm-color="danger"
        @confirm="removeChosenApplication"
        @cancel="applicationToRemove = null"
    />
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useAccessStore, useApplicationsStore, useAuthenticationStore, useUsersStore } from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrConfirmationDialog, FrInline, FrList, FrListItem, FrPage,
  FrSidebar, FrStack, FrText, FrTextField, FrToggleSwitch, FrTooltip,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";

// The role in this service's own application that every admin page needs
const ADMIN_ROLE = 'admin';

/**
 * One user's access, chosen from the list beside it. Each change saves at
 * once. The changes that would lock an admin out are disabled, with the reason
 */
export default {
  name: "AuthorizationAdmin",

  components: {
    LoadErrors, FrAutocomplete, FrBtn, FrCard, FrConfirmationDialog, FrInline, FrList, FrListItem,
    FrPage, FrSidebar, FrStack, FrText, FrTextField, FrToggleSwitch, FrTooltip,
  },

  data() {
    return {
      filter: '',
      applicationToGrant: null,
      applicationToRemove: null,
      removeDialog: false,
    };
  },

  computed: {
    ...mapState(useUsersStore, ['users', 'usersLoadError', 'selectedUser', 'selectedUserLoadError']),
    ...mapState(useApplicationsStore, ['applications', 'applicationsLoadError']),
    ...mapState(useAccessStore, ['access', 'rolesByApplication', 'accessLoadError']),
    ...mapState(useAuthenticationStore, ['actor']),

    userId() {
      return this.$route.params.userId || null;
    },

    // Both loads are this user's: never the user chosen before, still showing
    loaded() {
      return this.selectedUser?.details.userId === this.userId && this.access?.userId === this.userId;
    },

    shownUsers() {
      const filter = (this.filter ?? '').trim().toLowerCase();
      if (!filter) {
        return this.users;
      }
      return this.users.filter(user => [user.username, user.firstName, user.lastName, user.email]
          .some(field => (field ?? '').toLowerCase().includes(filter)));
    },

    authenticationService() {
      return this.applications.find(application => application.isAuthenticationService) ?? null;
    },

    hasAuthenticationService() {
      return !this.authenticationService
          || this.access.applications.some(each => each.applicationId === this.authenticationService.applicationId);
    },

    ungrantedApplications() {
      const granted = new Set(this.access?.applications.map(each => each.applicationId) ?? []);
      return this.applications.filter(application => !granted.has(application.applicationId));
    },

    isSelf() {
      return this.userId !== null && this.actor?.userId === this.userId;
    },
  },

  watch: {
    userId: {
      handler(userId) {
        this.loadUser(userId);
      },
    },
  },

  methods: {
    ...mapActions(useUsersStore, ['fetchUsers', 'selectUser', 'clearSelectedUser']),
    ...mapActions(useApplicationsStore, ['fetchApplications']),
    ...mapActions(useAccessStore, [
      'loadAccess', 'clearAccess', 'grantApplication', 'removeApplication', 'grantRole', 'removeRole',
    ]),

    userPath(userId) {
      return `/admin/authorization/${userId}`;
    },

    async loadUser(userId) {
      this.applicationToGrant = null;
      if (!userId) {
        this.clearSelectedUser();
        this.clearAccess();
        return;
      }
      await Promise.all([this.selectUser(userId), this.loadAccess(userId)]);
    },

    isAuthenticationService(application) {
      return application.applicationId === this.authenticationService?.applicationId;
    },

    // Every role the application has, held or not
    rolesOf(application) {
      return this.rolesByApplication[application.applicationId] ?? [];
    },

    holds(application, role) {
      return application.roles.some(held => held.roleId === role.roleId);
    },

    removeAccessBlockedReason(application) {
      return this.isSelf && this.isAuthenticationService(application)
          ? "You can't remove your own access to this service"
          : null;
    },

    // Only a held admin role is locked: granting it is always allowed
    removeRoleBlockedReason(application, role) {
      return this.isSelf && this.isAuthenticationService(application) && role.name === ADMIN_ROLE
          && this.holds(application, role)
          ? "You can't remove your own admin role"
          : null;
    },

    async grantChosenApplication() {
      if (await this.grantApplication(this.userId, this.applicationToGrant, this.authenticationService)) {
        this.applicationToGrant = null;
      }
    },

    askToRemove(application) {
      this.applicationToRemove = application;
      this.removeDialog = true;
    },

    async removeChosenApplication() {
      const application = this.applicationToRemove;
      this.applicationToRemove = null;
      await this.removeApplication(this.userId, application);
    },

    async toggleRole(role, held) {
      await (held ? this.grantRole(this.userId, role) : this.removeRole(this.userId, role));
    },
  },

  async mounted() {
    await Promise.all([this.fetchUsers(), this.fetchApplications()]);
    await this.loadUser(this.userId);
  },
}
</script>
