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
      <!-- It would end every session of yours, this one too: your own is changed on your Profile -->
      <fr-tooltip :text="isSelf ? 'Change yours on your Profile' : 'Reset password'">
        <fr-icon-btn
            icon="mdi-lock-reset"
            :label="`Reset password of ${userDetails.username}`"
            :disabled="isSelf"
            @click="openResetDialog"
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
            <fr-inline gap="small">
              <fr-chip v-if="suspended" color="danger" size="small" label="Suspended"/>
              <fr-text v-else>Active</fr-text>
              <fr-chip v-if="userDetails.mustChangePassword" color="warning" size="small" label="Must change password"/>
            </fr-inline>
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
        v-model="resetDialog"
        title="Reset Password"
        persistent
        confirm-text="Reset"
        confirm-color="danger"
        :confirm-disabled="!canReset"
        @cancel="resetDialog = false"
        @confirm="reset"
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
        <fr-form v-model="resetFormValid">
          <fr-stack>
            <fr-text-field
                required
                v-model="newPassword.password"
                :rules="newPasswordRules"
                type="password"
                label="New Password"
            ></fr-text-field>
            <fr-text-field
                required
                v-model="newPassword.confirm"
                :rules="confirmRules"
                type="password"
                label="Confirm New Password"
            ></fr-text-field>
            <fr-checkbox
                v-model="newPassword.mustChange"
                label="Ask them to choose a new password at next sign-in"
            />
          </fr-stack>
        </fr-form>
        <fr-text color="danger">They are signed out of every application, and must sign in with the new password.</fr-text>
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
  FrBtn, FrCard, FrCheckbox, FrChip, FrCopyField, FrDialog, FrForm, FrIconBtn, FrInline, FrPage, FrStack, FrTable,
  FrText, FrTextField, FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import { newPasswordRules } from "@/utils/passwords";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";

// Asking for their own by default: the admin has seen this one
const noPassword = () => ({ password: '', confirm: '', mustChange: true });

/**
 * One user, for an admin, read by their id: who they are, their names to
 * edit, the ways to their access and their sessions, and resetting their
 * password, suspending, reinstating or deleting them. The names typed are the page's own until
 * saved, so reloading the user leaves them be.
 */
export default {
  name: "UserDetails",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrCheckbox, FrChip, FrCopyField, FrDialog, FrForm, FrIconBtn, FrInline,
    FrPage, FrStack, FrTable, FrText, FrTextField, FrTooltip,
  },

  data() {
    return {
      form: { firstName: '', lastName: '' },
      formValid: false,
      suspendDialog: false,
      deleteDialog: false,
      // The Reset Password dialog's, kept apart from the names
      resetDialog: false,
      newPassword: noPassword(),
      resetFormValid: null,
      newPasswordRules,
      confirmRules: [
        value => value === this.newPassword.password || "Doesn't match the new password",
      ],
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

    canReset() {
      const { password, confirm } = this.newPassword;
      return this.resetFormValid === true && password === confirm;
    },

    // The service doesn't stop an admin suspending, deleting or resetting themself, so the page does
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
      'fetchUserDetails', 'updateUser', 'resetPassword', 'suspendUser', 'reinstateUser', 'deleteUser',
    ]),

    // Empty each time, so nothing typed before is left in it
    openResetDialog() {
      this.newPassword = noPassword();
      this.resetDialog = true;
    },

    // A failed reset keeps the dialog open with what was typed, to correct. A reset
    // changes the Status, so the user is read again
    async reset() {
      const { password, mustChange } = this.newPassword;
      if (await this.resetPassword({ userId: this.userId, password, mustChangePassword: mustChange })) {
        this.resetDialog = false;
        this.newPassword = noPassword();
        await this.fetchUserDetails(this.userId);
      }
    },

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
