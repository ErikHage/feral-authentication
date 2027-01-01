<template>
  <fr-page title="Sign in" max-width="600">
    <fr-alert v-if="refusal" color="danger" :title="refusal.title">
      {{ refusal.message }}
      <template #action>
        <fr-btn :to="applicationsPath">Go to my applications</fr-btn>
      </template>
    </fr-alert>
    <fr-inline v-else>
      <fr-spinner></fr-spinner>
      <fr-text>Signing you in to {{ applicationName ?? 'the application' }}…</fr-text>
    </fr-inline>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";
import { FrAlert, FrBtn, FrInline, FrPage, FrSpinner, FrText } from "@feral-auth/vue-components";

import applicationsApi from "@/api/applications-api";
import authorizationCodesApi from "@/api/authorization-codes-api";
import { useAuthenticationStore } from "@/store";
import { failureMessage } from "@/store/alerts";
import { leaveFor } from "@/utils/browser";
import { views } from "@/utils/constants";

// The service's message, when an admin asked the user to choose a new password first
const PASSWORD_MUST_CHANGE = 'The password must be changed first';

/**
 * Where an application sends the browser to sign its user in with PKCE. The
 * router guard has signed the user in first. The service checks the
 * application's request, and its answer says where the browser goes: back to
 * the application with a code, or with an error. When the service can't trust
 * the application, it says so here, and the browser goes nowhere.
 */
export default {
  name: 'AuthorizePage',

  components: { FrAlert, FrBtn, FrInline, FrPage, FrSpinner, FrText },

  data: () => ({
    // Set when the browser stays here: { title, message }
    refusal: null,
    // The application's name, once found among the user's own applications
    applicationName: null,
    applicationsPath: `${views.dashboard.path}/applications`,
  }),

  computed: {
    ...mapState(useAuthenticationStore, [
      'token',
    ]),
  },

  methods: {
    ...mapActions(useAuthenticationStore, [
      'endExpiredSession', 'passwordMustChange',
    ]),

    /**
     * Names the application while the service answers. Only an application the
     * user has access to is found, and the service refuses any other. Never
     * waited for: when it fails or comes late, the page says "the application".
     */
    async nameApplication() {
      try {
        const applications = await applicationsApi.fetchApplicationsForUser(this.token);
        const clientId = this.$route.query.client_id;
        this.applicationName = applications.find(each => each.applicationId === clientId)?.applicationName ?? null;
      } catch (err) {
        console.log(err);
      }
    },

    async authorize() {
      let redirectUrl;
      try {
        redirectUrl = await authorizationCodesApi.authorize(this.token, this.$route.query);
      } catch (err) {
        console.log(err);
        await this.refuse(err);
        return;
      }
      // Replaced, not pushed: the page with the code stays out of the history
      leaveFor(redirectUrl);
    },

    async refuse(err) {
      const response = err.response;

      // The portal's token expired after the guard checked it: sign in again,
      // and come back here with the same request
      if (response?.status === 401) {
        this.endExpiredSession();
        await this.$router.replace({ name: views.login.name, query: { redirect: this.$route.fullPath } });
        return;
      }

      // An admin asked for a new password, and the portal couldn't read that on the reload:
      // choose it, and come back here with the same request
      if (response?.status === 403 && response.data?.errors?.[0]?.message === PASSWORD_MUST_CHANGE) {
        this.passwordMustChange();
        await this.$router.replace({ name: views.changePassword.name, query: { redirect: this.$route.fullPath } });
        return;
      }

      // The service's reason, written for people
      if (response?.status === 400 && response.data?.error) {
        this.refusal = {
          title: "This application can't sign you in",
          message: response.data.error_description ?? response.data.error,
        };
        return;
      }

      this.refusal = {
        title: "Couldn't sign you in",
        message: failureMessage(err, 'The sign-in failed'),
      };
    },
  },

  mounted() {
    this.nameApplication();
    this.authorize();
  },
}
</script>
