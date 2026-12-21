<template>
  <fr-page>
    <LoadErrors :messages="[applicationsLoadError]"/>
    <fr-card padding="none">
      <fr-data-table
          title="Manage Applications"
          :columns="columns"
          :items="applications"
          item-value="applicationId"
          :loading="loading"
      >
        <template #actions>
          <fr-btn @click="openDialog()">Add</fr-btn>
          <fr-btn @click="refreshData()">Refresh</fr-btn>
        </template>
        <template #cell.actions="{ item }">
          <fr-icon-btn icon="mdi-pencil" :label="`Edit ${item.applicationName}`" @click="goToApplicationDetails(item)"/>
        </template>
      </fr-data-table>
    </fr-card>

    <fr-dialog
        v-model="dialog"
        title="Add Application"
        persistent
        confirm-text="Create"
        :confirm-disabled="!formValid"
        @cancel="closeDialog"
        @confirm="saveApplication"
    >
      <fr-form ref="applicationForm" v-model="formValid">
        <fr-stack>
          <fr-text-field v-model="form.applicationName" label="Name" required></fr-text-field>
          <fr-text-field v-model="form.applicationUrl" label="Url" required></fr-text-field>
          <fr-text-field
              v-model="form.redirectUri"
              label="Redirect URI"
              hint="Optional. Where sign-in with PKCE returns, matched exactly"
          ></fr-text-field>
          <!-- Its first key pair, made with it: more are generated on its Keys tab -->
          <fr-text-field
              v-model="keyName"
              label="Key Name"
              required
              hint="Its first key, which signs its tokens"
          ></fr-text-field>
          <fr-segmented-control
              v-model="form.algorithm"
              :options="algorithms"
              label="Algorithm"
          ></fr-segmented-control>
          <fr-text-field
              v-model="form.expiration"
              label="Key Expiration"
              required
              :rules="[futureExpirationRule]"
              type="datetime-local"
          ></fr-text-field>
        </fr-stack>
      </fr-form>
    </fr-dialog>

  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore } from "@/store";
import { defaultAlgorithm, defaultKeyExpiration, futureExpirationRule, nextKeyName } from "@/utils/keys";
import {
  FrBtn, FrCard, FrDataTable, FrDialog, FrForm, FrIconBtn, FrPage, FrSegmentedControl,
  FrStack, FrTextField,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";

// Empty but for the first key's algorithm and expiration, which are offered
function newForm() {
  return {
    applicationName: '',
    applicationUrl: '',
    redirectUri: '',
    algorithm: defaultAlgorithm,
    expiration: defaultKeyExpiration(new Date()),
  };
}

export default {
  name: "ApplicationsAdmin",

  components: {
    LoadErrors, FrBtn, FrCard, FrDataTable, FrDialog, FrForm, FrIconBtn, FrPage, FrSegmentedControl,
    FrStack, FrTextField,
  },

  data() {
    return {
      dialog: false,
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      form: newForm(),
      // The key's name follows the application's until it is typed in
      typedKeyName: null,
      algorithms: ['EdDSA', 'RS256'],
      columns: [
        { label: 'Application Name', key: 'applicationName' },
        { label: 'Application Url', key: 'applicationUrl' },
        { label: 'Key Id', key: 'keyPairId' },
        { label: 'Prev Key Id', key: 'previousKeyPairId' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
    };
  },

  computed: {
    ...mapState(useApplicationsStore, [
      'applications', 'loading', 'applicationsLoadError',
    ]),

    keyName: {
      get() {
        return this.typedKeyName ?? (this.form.applicationName ? nextKeyName(this.form.applicationName, []) : '');
      },
      set(keyName) {
        this.typedKeyName = keyName;
      },
    },
  },

  methods: {
    futureExpirationRule,

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
      'createApplication',
    ]),

    async refreshData() {
      await this.fetchApplications();
    },

    resetForm() {
      this.form = newForm();
      this.typedKeyName = null;
    },

    async openDialog() {
      this.resetForm();
      this.dialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.applicationForm.resetValidation();
    },

    closeDialog() {
      this.dialog = false;
    },

    async saveApplication() {
      const valid = await this.$refs.applicationForm.validate();
      if (valid) {
        await this.createApplication({ ...this.form, keyName: this.keyName });
        await this.refreshData();
        this.dialog = false;
      } else {
        console.log('create app form invalid');
      }
    },

    goToApplicationDetails(application) {
      this.$router.push(`/admin/applications/${application.applicationId}`);
    }
  },

  mounted() {
    this.refreshData();
  },
}
</script>

<style scoped>

</style>