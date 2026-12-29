<template>
  <fr-page title="User Details">
    <template v-if="userDetails" #actions>
      <!-- Icons with tooltips, as in the users list -->
      <fr-tooltip text="Manage access">
        <fr-icon-btn icon="mdi-account-key" :label="`Manage access of ${userDetails.username}`" :to="`/admin/authorization/${userId}`"/>
      </fr-tooltip>
      <fr-tooltip text="Sessions">
        <fr-icon-btn icon="mdi-devices" :label="`Sessions of ${userDetails.username}`" :to="`/admin/users/${userId}/sessions`"/>
      </fr-tooltip>
    </template>
    <LoadErrors :messages="[userDetailsLoadError]"/>

    <fr-card v-if="userNotFound">
      <fr-text>No user with this id</fr-text>
    </fr-card>

    <fr-card v-else-if="userDetails">
      <fr-form v-model="formValid">
        <fr-stack>
          <!-- The service changes only the names, so the rest is text under its label. The id can be copied -->
          <DetailValue label="User Id"><fr-copy-field :text="userDetails.userId"/></DetailValue>
          <DetailValue label="Username"><fr-text>{{ userDetails.username }}</fr-text></DetailValue>
          <DetailValue label="Email"><fr-text>{{ userDetails.email }}</fr-text></DetailValue>
          <DetailValue label="Last Login"><fr-text>{{ formatDateTime(userDetails.lastLogin) }}</fr-text></DetailValue>
          <DetailValue label="Status">
            <fr-chip v-if="suspended" color="danger" size="small" label="Suspended"/>
            <fr-text v-else>Active</fr-text>
          </DetailValue>
          <fr-text-field v-model="form.firstName" label="First Name" required/>
          <fr-text-field v-model="form.lastName" label="Last Name" required/>
        </fr-stack>
      </fr-form>
      <template #actions>
        <fr-btn @click="load">Reset</fr-btn>
        <fr-btn :disabled="!formValid || !isChanged" @click="save">Save</fr-btn>
      </template>
    </fr-card>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useUsersStore } from "@/store";
import {
  FrBtn, FrCard, FrChip, FrCopyField, FrForm, FrIconBtn, FrPage, FrStack, FrText, FrTextField, FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";

/**
 * One user, for an admin, read by their id: who they are, their names to
 * edit, and the ways to their access and their sessions. The names typed
 * are the page's own until saved, so reloading the user leaves them be.
 */
export default {
  name: "UserDetails",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCopyField, FrForm, FrIconBtn, FrPage, FrStack, FrText,
    FrTextField, FrTooltip,
  },

  data() {
    return {
      form: { firstName: '', lastName: '' },
      formValid: false,
    };
  },

  computed: {
    ...mapState(useUsersStore, [
      'userDetails', 'userDetailsLoadError', 'userNotFound',
    ]),

    userId() {
      return this.$route.params.userId;
    },

    suspended() {
      return this.userDetails.isSuspended === 'Y';
    },

    isChanged() {
      return this.form.firstName !== this.userDetails.firstName || this.form.lastName !== this.userDetails.lastName;
    },
  },

  methods: {
    formatDateTime,

    ...mapActions(useUsersStore, [
      'fetchUserDetails', 'updateUser',
    ]),

    // Loads the user, and puts their saved names back in the fields
    async load() {
      await this.fetchUserDetails(this.userId);
      if (this.userDetails) {
        this.form = { firstName: this.userDetails.firstName, lastName: this.userDetails.lastName };
      }
    },

    async save() {
      if (await this.updateUser({ userId: this.userId, ...this.form })) {
        await this.load();
      }
    },
  },

  watch: {
    // Another user's page reuses this one
    userId() {
      this.load();
    },
  },

  mounted() {
    this.load();
  },
}
</script>
