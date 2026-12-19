<template>
  <fr-page :title="title">
    <template #actions>
      <fr-btn color="success" @click="refreshData">Refresh</fr-btn>
    </template>
    <LoadErrors :messages="[userSessionsLoadError, usersLoadError, applicationsLoadError]"/>

    <fr-text v-if="!userSessionsLoadError && userSessions.length === 0">No sessions</fr-text>
    <fr-row>
      <fr-col cols="12" md="6" v-for="session in userSessions" v-bind:key="session.sessionId">
        <SessionCard
            :session="session"
            :application-name="applicationNameOf(session.applicationId)"
            :logo="logoOf(session.applicationId)"
            :current="isCurrentSession(session.sessionId)"
            end-label="End"
            @end="endSession"
        />
      </fr-col>
    </fr-row>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useAuthenticationStore, useSessionsStore, useUsersStore } from "@/store";
import { FrBtn, FrCol, FrPage, FrRow, FrText } from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import SessionCard from "@/components/SessionCard.vue";
import { mascotOf } from "@/utils/assets";

/**
 * One user's sessions, for an admin, with the sign-in each renews: where it
 * came from and when it ends. Ending a sign-in's session ends the sign-in, so
 * the user signs in again on that device.
 */
export default {
  name: 'UserSessions',

  components: { LoadErrors, SessionCard, FrBtn, FrCol, FrPage, FrRow, FrText },

  computed: {
    ...mapState(useAuthenticationStore, [
      'actor',
    ]),

    ...mapState(useSessionsStore, [
      'userSessions', 'userSessionsLoadError',
    ]),

    ...mapState(useUsersStore, [
      'users', 'usersLoadError',
    ]),

    ...mapState(useApplicationsStore, [
      'applications', 'applicationsLoadError',
    ]),

    userId() {
      return this.$route.params.userId;
    },

    // The user's name once the users are loaded; until then, or if they can't be, the id
    title() {
      const user = this.users.find(each => each.userId === this.userId);
      return `Sessions of ${user?.username ?? this.userId}`;
    },
  },

  methods: {
    ...mapActions(useSessionsStore, [
      'fetchSessionsOfUser',
      'endSessionOfUser',
    ]),

    ...mapActions(useUsersStore, [
      'fetchUsers',
    ]),

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
    ]),

    applicationOf(applicationId) {
      return this.applications.find(application => application.applicationId === applicationId);
    },

    applicationNameOf(applicationId) {
      return this.applicationOf(applicationId)?.applicationName ?? applicationId;
    },

    // An application not in the list shows as its id, so it has no logo either
    logoOf(applicationId) {
      const application = this.applicationOf(applicationId);
      return application ? mascotOf(application) : undefined;
    },

    // An admin looking at their own sessions: logging out ends the current one
    isCurrentSession(sessionId) {
      return this.actor?.sessionId === sessionId;
    },

    async refreshData() {
      await this.fetchSessionsOfUser(this.userId);
    },

    async endSession(sessionId) {
      await this.endSessionOfUser(sessionId);
      await this.refreshData();
    },
  },

  mounted() {
    this.refreshData();
    this.fetchUsers();
    this.fetchApplications();
  },
}
</script>
