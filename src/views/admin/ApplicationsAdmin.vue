<template>
  <fr-page>
    <LoadErrors :messages="[applicationsLoadError, keysLoadError]"/>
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
          <fr-autocomplete
              v-model="form.keyPairId"
              :options="freeKeys"
              option-label="keyName"
              option-value="keyId"
              option-description="algorithm"
              label="Key"
              required
          ></fr-autocomplete>
        </fr-stack>
      </fr-form>
    </fr-dialog>

  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useKeysStore } from "@/store";
import { keysFreeFor } from "@/utils/keys";
import {
  FrAutocomplete, FrBtn, FrCard, FrDataTable, FrDialog, FrForm, FrIconBtn, FrPage,
  FrStack, FrTextField,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";

export default {
  name: "ApplicationsAdmin",

  components: {
    LoadErrors, FrAutocomplete, FrBtn, FrCard, FrDataTable, FrDialog, FrForm, FrIconBtn, FrPage,
    FrStack, FrTextField,
  },

  data() {
    return {
      dialog: false,
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      form: {
        applicationName: '',
        applicationUrl: '',
        redirectUri: '',
        keyPairId: '',
      },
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

    ...mapState(useKeysStore, [
      'availableKeys', 'keysLoadError',
    ]),

    freeKeys() {
      return keysFreeFor(this.availableKeys, this.applications, undefined);
    },
  },

  methods: {
    ...mapActions(useApplicationsStore, [
      'fetchApplications',
      'createApplication',
    ]),

    ...mapActions(useKeysStore, [
      'fetchKeys',
    ]),

    async refreshData() {
      await this.fetchApplications();
      await this.fetchKeys();
    },

    resetForm() {
      this.form = {
        applicationName: '',
        applicationUrl: '',
        redirectUri: '',
        keyPairId: '',
      };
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
        await this.createApplication(this.form);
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