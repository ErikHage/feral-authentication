<template>
  <fr-page v-if="userDetails" :title="`${savedDetails.firstName} ${savedDetails.lastName}`">
    <fr-row>
      <fr-col cols="12" md="6">
        <fr-card title="Personal Details">
          <fr-form v-model="formValid">
            <fr-stack>
              <fr-text-field
                  required
                  v-model="userDetails.firstName"
                  label="First Name"
              ></fr-text-field>
              <fr-text-field
                  required
                  v-model="userDetails.lastName"
                  label="Last Name"
              ></fr-text-field>
              <!-- Only the name can be changed: the rest is text under its label, not fields -->
              <fr-grid :min-item-width="160">
                <DetailValue label="Username"><fr-text>{{ userDetails.username }}</fr-text></DetailValue>
                <DetailValue label="Email"><fr-text>{{ userDetails.email }}</fr-text></DetailValue>
                <DetailValue label="Last Login"><fr-text>{{ localTime(userDetails.lastLogin) }}</fr-text></DetailValue>
                <DetailValue label="Suspended">
                  <fr-text>{{ userDetails.isSuspended === 'Y' ? 'Yes' : 'No' }}</fr-text>
                </DetailValue>
              </fr-grid>
            </fr-stack>
          </fr-form>
          <template #actions>
            <fr-btn
                :disabled="!formValid || !isChanged"
                @click="updateUserDetails">
              Save
            </fr-btn>
          </template>
        </fr-card>
      </fr-col>

      <fr-col cols="12" md="6">
        <fr-card title="Access">
          <fr-stack>
            <fr-card
                v-for="application in applications"
                :key="application.applicationId"
                tonal
                title-size="small"
                :title="application.applicationName"
                role="region"
                :aria-label="application.applicationName"
            >
              <fr-inline wrap>
                <fr-chip
                    v-for="role in application.roles"
                    :key="role.roleId"
                    v-fr-tooltip="role.description"
                >{{ role.name }}
                </fr-chip>
                <fr-text v-if="application.roles.length === 0" muted>No roles</fr-text>
              </fr-inline>
            </fr-card>
            <fr-text v-if="applications.length === 0" muted>You can't log in to any application yet.</fr-text>
          </fr-stack>
        </fr-card>
      </fr-col>
    </fr-row>
  </fr-page>
  <!-- A failed load leaves no form, so its alert shows on its own -->
  <fr-page v-else>
    <LoadErrors :messages="[currentUserLoadError]"/>
  </fr-page>
</template>

<script>

import { mapActions, mapState } from "pinia";
import { useUsersStore } from "@/store";
import {
  FrBtn, FrCard, FrChip, FrCol, FrForm, FrGrid, FrInline, FrPage, FrRow, FrStack, FrText, FrTextField,
  vFrTooltip,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { localTime } from "@/utils/dates";

export default {
  name: 'UserProfile',

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCol, FrForm, FrGrid, FrInline, FrPage, FrRow,
    FrStack, FrText, FrTextField,
  },

  // The app doesn't install the library's plugin, which would register it
  directives: { frTooltip: vFrTooltip },

  data() {
    return {
      // The stored user, and the copy the form edits until Save
      savedDetails: null,
      userDetails: null,
      // Each application the user may log in to, with their roles in it
      applications: [],
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
    };
  },

  computed: {
    isChanged() {
      return ['firstName', 'lastName']
          .some(field => this.userDetails[field] !== this.savedDetails[field]);
    },

    ...mapState(useUsersStore, [
      'currentUser', 'currentUserLoadError',
    ]),
  },

  methods: {
    localTime,

    ...mapActions(useUsersStore, [
      'loadCurrentUser',
      'updateCurrentUser',
    ]),

    async refreshData() {
      await this.loadCurrentUser();
      if (!this.currentUser) {
        return;
      }
      this.applications = this.currentUser.applications ?? [];
      this.savedDetails = this.currentUser.details;
      this.userDetails = { ...this.savedDetails };
    },

    // A failed save keeps the change, to correct
    async updateUserDetails() {
      const { firstName, lastName } = this.userDetails;
      if (await this.updateCurrentUser({ firstName, lastName })) {
        await this.refreshData();
      }
    }
  },

  mounted() {
    this.refreshData();
  },
}
</script>
