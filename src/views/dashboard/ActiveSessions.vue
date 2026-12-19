<template>
  <fr-page v-if="sessions" title="Active Sessions">
    <template #actions>
      <fr-btn color="success" @click="refreshData">Refresh</fr-btn>
    </template>
    <LoadErrors :messages="[sessionsLoadError, userApplicationsLoadError]"/>

    <fr-row>
      <fr-col cols="12" md="6" v-for="session in sessions" v-bind:key="session.sessionId">
        <SessionCard
            :session="session"
            :application-name="applicationNameOf(session.applicationId)"
            :logo="logoOf(session.applicationId)"
            :current="isCurrentSession(session.sessionId)"
            end-label="Revoke"
            @end="revokeSession"
        />
      </fr-col>
    </fr-row>
  </fr-page>
</template>

<script>

import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useAuthenticationStore, useSessionsStore } from "@/store";
import { FrBtn, FrCol, FrPage, FrRow } from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import SessionCard from "@/components/SessionCard.vue";
import { mascotOf } from "@/utils/assets";

export default {
  name: 'ActiveSessions',

  components: { LoadErrors, SessionCard, FrBtn, FrCol, FrPage, FrRow },

  computed: {
    ...mapState(useAuthenticationStore, [
      'actor',
    ]),

    ...mapState(useSessionsStore, [
      'sessions', 'sessionsLoadError',
    ]),

    ...mapState(useApplicationsStore, [
      'userAllowedApplications', 'userApplicationsLoadError',
    ]),
  },

  methods: {
    ...mapActions(useSessionsStore, [
      'fetchUserSessions',
      'deleteSessionById',
    ]),

    ...mapActions(useApplicationsStore, [
      'fetchApplicationsForCurrentUser',
    ]),

    // A session names only its application's id. The user's own applications
    // name most; any other shows as its id
    applicationOf(applicationId) {
      return this.userAllowedApplications.find(application => application.applicationId === applicationId);
    },

    applicationNameOf(applicationId) {
      return this.applicationOf(applicationId)?.applicationName ?? applicationId;
    },

    // An application not in the list shows as its id, so it has no logo either
    logoOf(applicationId) {
      const application = this.applicationOf(applicationId);
      return application ? mascotOf(application) : undefined;
    },

    async refreshData() {
      await this.fetchUserSessions();
    },

    isCurrentSession(sessionId) {
      return this.actor.sessionId === sessionId;
    },

    async revokeSession(sessionId) {
      await this.deleteSessionById(sessionId);
      await this.refreshData();
    }
  },

  mounted() {
    this.refreshData();
    this.fetchApplicationsForCurrentUser();
  },
}
</script>
