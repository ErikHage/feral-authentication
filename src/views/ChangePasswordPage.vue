<template>
  <fr-page title="Choose a New Password" max-width="450">
    <fr-card>
      <fr-form v-model="formValid">
        <fr-stack>
          <fr-text>An admin set your password. Choose your own before you go on.</fr-text>
          <fr-text-field
              required
              v-model="passwords.current"
              type="password"
              label="Current Password"
              description="The one the admin gave you"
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
      <template #actions>
        <fr-btn @click="logoutUser">Log out</fr-btn>
        <fr-btn :disabled="!canChange || changing" @click="change">Change</fr-btn>
      </template>
    </fr-card>
  </fr-page>
</template>

<script>
import { nextTick } from "vue";
import { mapActions } from "pinia";
import { FrBtn, FrCard, FrForm, FrPage, FrStack, FrText, FrTextField } from "@feral-auth/vue-components";

import { PASSWORD_CHANGED, useAuthenticationStore, useUsersStore } from "@/store";
import { notify } from "@/store/notifications";
import { views } from "@/utils/constants";
import { newPasswordRules } from "@/utils/passwords";
import { portalPath } from "@/utils/redirects";

/**
 * Where the guard sends a user whose password an admin set, asking them to
 * choose their own: nothing else of the portal, nor any application's sign-in,
 * until they do. Then on to where they were going. Outside the app shell, so
 * logging out is the only other way on.
 */
export default {
  name: 'ChangePasswordPage',

  components: { FrBtn, FrCard, FrForm, FrPage, FrStack, FrText, FrTextField },

  data() {
    return {
      passwords: { current: '', new: '', confirm: '' },
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      changing: false,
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
    canChange() {
      const { current, new: next, confirm } = this.passwords;
      return this.formValid === true && next === confirm && next !== current;
    },
  },

  methods: {
    ...mapActions(useUsersStore, ['changeOwnPassword']),
    ...mapActions(useAuthenticationStore, ['passwordChanged', 'logout']),

    // A failed change keeps what was typed, to correct
    async change() {
      this.changing = true;
      const { current, new: next } = this.passwords;
      const changed = await this.changeOwnPassword({ currentPassword: current, newPassword: next }, { announce: false });
      this.changing = false;
      if (!changed) {
        return;
      }
      this.passwordChanged();
      await this.$router.replace(portalPath(this.$route.query.redirect));
      // Once the page it went to has its frame, whose toasts are the ones shown
      await nextTick();
      notify('success', PASSWORD_CHANGED);
    },

    async logoutUser() {
      const warning = await this.logout();
      await this.$router.push({ name: views.login.name });
      if (warning) {
        notify('warning', warning);
      }
    },
  },
}
</script>
