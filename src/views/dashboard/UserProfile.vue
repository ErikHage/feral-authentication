<template>
  <fr-page v-if="userDetails" :title="`${savedDetails.firstName} ${savedDetails.lastName}`">
    <!-- What the user can do with their account, beyond editing their details -->
    <template #actions>
      <fr-btn @click="openPasswordDialog">Change Password</fr-btn>
    </template>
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
              <DetailValue label="Username"><fr-text>{{ userDetails.username }}</fr-text></DetailValue>
              <DetailValue label="Email"><fr-text>{{ userDetails.email }}</fr-text></DetailValue>
              <DetailValue label="Last Login"><fr-text>{{ formatDateTime(userDetails.lastLogin) }}</fr-text></DetailValue>
              <DetailValue label="Suspended">
                <fr-text>{{ userDetails.isSuspended === 'Y' ? 'Yes' : 'No' }}</fr-text>
              </DetailValue>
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

    <fr-dialog
        v-model="passwordDialog"
        title="Change Password"
        persistent
        confirm-text="Change"
        :confirm-disabled="!canChangePassword"
        @cancel="passwordDialog = false"
        @confirm="changePassword"
    >
      <fr-form v-model="passwordFormValid">
        <fr-stack>
          <fr-text-field
              required
              v-model="passwords.current"
              type="password"
              label="Current Password"
          ></fr-text-field>
          <fr-text-field
              required
              v-model="passwords.new"
              :rules="newRules"
              type="password"
              label="New Password"
          ></fr-text-field>
          <fr-text-field
              required
              v-model="passwords.confirm"
              :rules="confirmRules"
              type="password"
              label="Confirm New Password"
          ></fr-text-field>
        </fr-stack>
      </fr-form>
    </fr-dialog>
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
  FrBtn, FrCard, FrChip, FrCol, FrDialog, FrForm, FrInline, FrPage, FrRow, FrStack, FrText, FrTextField,
  formatDateTime, vFrTooltip,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { newPasswordRules } from "@/utils/passwords";

const noPasswords = () => ({ current: '', new: '', confirm: '' });

export default {
  name: 'UserProfile',

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCol, FrDialog, FrForm, FrInline, FrPage, FrRow,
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
      // The Change Password dialog's, kept apart from the details
      passwordDialog: false,
      passwords: noPasswords(),
      passwordFormValid: null,
      newRules: [
        ...newPasswordRules,
        value => value !== this.passwords.current || 'Must differ from the current password',
      ],
      confirmRules: [
        value => value === this.passwords.new || "Doesn't match the new password",
      ],
    };
  },

  computed: {
    // Each field checks itself; the confirmation and the difference are checked again here,
    // since a field isn't checked again when another one changes
    canChangePassword() {
      const { current, new: next, confirm } = this.passwords;
      return this.passwordFormValid === true && next === confirm && next !== current;
    },

    isChanged() {
      return ['firstName', 'lastName']
          .some(field => this.userDetails[field] !== this.savedDetails[field]);
    },

    ...mapState(useUsersStore, [
      'currentUser', 'currentUserLoadError',
    ]),
  },

  methods: {
    formatDateTime,

    ...mapActions(useUsersStore, [
      'loadCurrentUser',
      'updateCurrentUser',
      'changeOwnPassword',
    ]),

    // Empty each time, so nothing typed before is left in it
    openPasswordDialog() {
      this.passwords = noPasswords();
      this.passwordDialog = true;
    },

    // A failed change keeps the dialog open with what was typed, to correct
    async changePassword() {
      const { current, new: next } = this.passwords;
      if (await this.changeOwnPassword({ currentPassword: current, newPassword: next })) {
        this.passwordDialog = false;
      }
    },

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
