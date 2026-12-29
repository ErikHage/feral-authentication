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
      <!-- Harmless, so it needs no dialog -->
      <fr-tooltip v-if="suspended" text="Reinstate">
        <fr-icon-btn icon="mdi-account-check" :label="`Reinstate ${userDetails.username}`" @click="reinstate"/>
      </fr-tooltip>
      <!-- Your own account would lock you out: the tooltip says why it's off -->
      <fr-tooltip v-else :text="isSelf ? 'You can\'t suspend yourself' : 'Suspend'">
        <fr-icon-btn
            icon="mdi-account-cancel"
            :label="`Suspend ${userDetails.username}`"
            :disabled="isSelf"
            @click="suspendDialog = true"
        />
      </fr-tooltip>
      <fr-tooltip :text="isSelf ? 'You can\'t delete yourself' : 'Delete'">
        <fr-icon-btn
            icon="mdi-delete"
            :label="`Delete ${userDetails.username}`"
            :disabled="isSelf"
            @click="deleteDialog = true"
        />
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

    <fr-dialog
        v-model="suspendDialog"
        title="Suspend User"
        confirm-text="Suspend"
        confirm-color="danger"
        @confirm="suspend"
    >
      <fr-stack>
        <fr-table>
          <tbody>
          <tr>
            <th>Username</th>
            <td>{{ userDetails?.username }}</td>
          </tr>
          </tbody>
        </fr-table>
        <fr-text color="danger">They are signed out of every application, and can't sign in until reinstated.</fr-text>
      </fr-stack>
    </fr-dialog>

    <fr-dialog
        v-model="deleteDialog"
        title="Delete User"
        confirm-text="Delete"
        confirm-color="danger"
        @confirm="remove"
    >
      <fr-stack>
        <fr-table>
          <tbody>
          <tr>
            <th>Username</th>
            <td>{{ userDetails?.username }}</td>
          </tr>
          </tbody>
        </fr-table>
        <fr-text color="danger">Are you sure? This cannot be undone!</fr-text>
      </fr-stack>
    </fr-dialog>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useAuthenticationStore, useUsersStore } from "@/store";
import { listQueries } from "@/utils/list-filters";
import {
  FrBtn, FrCard, FrChip, FrCopyField, FrDialog, FrForm, FrIconBtn, FrPage, FrStack, FrTable, FrText, FrTextField,
  FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";

/**
 * One user, for an admin, read by their id: who they are, their names to
 * edit, the ways to their access and their sessions, and suspending,
 * reinstating or deleting them. The names typed are the page's own until
 * saved, so reloading the user leaves them be.
 */
export default {
  name: "UserDetails",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCopyField, FrDialog, FrForm, FrIconBtn, FrPage, FrStack,
    FrTable, FrText, FrTextField, FrTooltip,
  },

  data() {
    return {
      form: { firstName: '', lastName: '' },
      formValid: false,
      suspendDialog: false,
      deleteDialog: false,
    };
  },

  computed: {
    ...mapState(useUsersStore, [
      'userDetails', 'userDetailsLoadError', 'userNotFound',
    ]),

    ...mapState(useAuthenticationStore, [
      'actor',
    ]),

    userId() {
      return this.$route.params.userId;
    },

    // The service doesn't stop an admin suspending or deleting themself, so the page does
    isSelf() {
      return this.actor?.userId === this.userId;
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
      'fetchUserDetails', 'updateUser', 'suspendUser', 'reinstateUser', 'deleteUser',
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

    // Reloads the user but not the fields, so names typed and not yet saved stay
    async suspend() {
      this.suspendDialog = false;
      await this.suspendUser(this.userId);
      await this.fetchUserDetails(this.userId);
    },

    async reinstate() {
      await this.reinstateUser(this.userId);
      await this.fetchUserDetails(this.userId);
    },

    // There's nothing left to show, so back to the list, as it was last filtered
    async remove() {
      this.deleteDialog = false;
      if (await this.deleteUser(this.userId)) {
        await this.$router.push({ path: '/admin/users', query: listQueries.UsersAdmin ?? {} });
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
