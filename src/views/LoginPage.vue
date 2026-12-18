<template>
  <fr-container max-width="450" fill-height>
    <fr-stack>
      <fr-inline justify="center">
        <fr-image
            :src="getLogoPath()"
            alt="Logo"
            width="250"
        ></fr-image>
      </fr-inline>

      <fr-card title="Login">
        <!-- FrForm stops the page submitting, and emits submit itself, with whether
             every field passed -->
        <fr-form @submit="login">
          <fr-stack>
            <fr-text-field
                v-model="username"
                label="Username"
                type="text"
                required
            ></fr-text-field>

            <fr-text-field
                v-model="password"
                label="Password"
                type="password"
                required
            ></fr-text-field>

            <fr-inline justify="center">
              <fr-btn v-if="showLoginButton" type="submit">Submit</fr-btn>
              <fr-spinner v-else></fr-spinner>
            </fr-inline>
          </fr-stack>
        </fr-form>
      </fr-card>
    </fr-stack>
  </fr-container>
</template>

<script>
import { nextTick } from "vue";
import { useAuthenticationStore } from '@/store';
import { notify } from "@/store/notifications";
import { mapActions, mapState } from "pinia";
import {
  FrBtn, FrCard, FrContainer, FrForm, FrImage, FrInline, FrSpinner, FrStack, FrTextField,
} from "@feral-auth/vue-components";
import { getAssetPath } from "@/utils/assets";

export default {
  name: 'LoginPage',

  components: {
    FrBtn, FrCard, FrContainer, FrForm, FrImage, FrInline, FrSpinner, FrStack, FrTextField,
  },

  data: () => ({
    username: '',
    password: '',
  }),

  computed: {
    ...mapState(useAuthenticationStore, [
        'isAuthenticated', 'loading',
    ]),

    // A spinner in its place while logging in, and once logged in
    showLoginButton() {
      return !this.loading && !this.isAuthenticated;
    },
  },

  methods: {
    ...mapActions(useAuthenticationStore, [
        'restoreSession',
        'authenticate',
    ]),

    // To the page the guard sent them from, if it's one of ours. Resolves once
    // the router is there
    delayedRedirect() {
      const redirect = this.$route.query.redirect;
      const destination = typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
          ? redirect
          : '/dashboard/applications';

      return new Promise((resolve) => {
        setTimeout(async () => {
          await this.$router.push(destination);
          resolve();
        }, 500);
      });
    },

    getLogoPath() {
      return getAssetPath('/ai-rooster.jpg');
    },

    // An empty field shows its message under it, and nothing is sent
    async login(valid) {
      if (!valid) {
        return;
      }
      await this.authenticate(this.username, this.password);

      // It's no use on the page now
      this.password = '';

      if (this.isAuthenticated) {
        await this.delayedRedirect();
        // Once FrAppShell has replaced the logged-out frame, whose toasts go with it
        await nextTick();
        notify('success', 'Login Succeeded!');
      }
    },
  },

  async mounted() {
    await this.restoreSession();

    if (this.isAuthenticated) {
      this.delayedRedirect();
    }
  }
}
</script>

<style scoped>

</style>