<template>
  <fr-page v-if="userApplications" title="Available Applications">
    <LoadErrors :messages="[userApplicationsLoadError]"/>
    <fr-row>
      <fr-col v-for="application in userApplications"
              v-bind:key="application.applicationId"
              cols="12" sm="6" md="4" lg="3"
      >
        <fr-card class="text-center" :title="application.applicationName">
          <a class="application-link" :href="linkTo(application)" :aria-label="`Open ${application.applicationName}`">
            <fr-image
                :src="getAssetPathToDisplay(application)"
                alt="Logo"
                width="125"
                class="mx-auto"
            ></fr-image>
          </a>
        </fr-card>
      </fr-col>
    </fr-row>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, } from "@/store";
import { mascotOf } from "@/utils/assets";
import { withPortalAsIssuer } from "@/utils/browser";
import { FrCard, FrCol, FrImage, FrPage, FrRow } from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";

export default {
  name: 'ApplicationPicker',

  components: { LoadErrors, FrCard, FrCol, FrImage, FrPage, FrRow },

  data() {
    return {
      userApplications: null,
    };
  },

  computed: {
    ...mapState(useApplicationsStore, [
      'userAllowedApplications',
      'userApplicationsLoadError',
    ]),
  },

  methods: {
    ...mapActions(useApplicationsStore, [
      'fetchApplicationsForCurrentUser',
    ]),

    getAssetPathToDisplay(application) {
      return mascotOf(application);
    },

    // The portal as iss: the application signs on for whoever is signed in here
    linkTo(application) {
      return withPortalAsIssuer(application.applicationUrl);
    },

    async refreshData() {
      await this.fetchApplicationsForCurrentUser();
      this.userApplications = this.userAllowedApplications;
    },
  },

  mounted() {
    this.refreshData();
  },
}
</script>

<style scoped>
/* A block, so the logo in it centres */
.application-link {
  display: block;
}
</style>
