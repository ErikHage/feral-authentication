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
          <fr-text-field v-model="form.applicationName" label="Name" :rules="rules.applicationName"></fr-text-field>
          <fr-text-field v-model="form.applicationUrl" label="Url" :rules="rules.applicationUrl"></fr-text-field>
          <fr-text-field v-model="form.scope" label="Scope" :rules="rules.scope"></fr-text-field>
          <fr-autocomplete
              v-model="form.keyPairId"
              :options="availableKeys"
              option-label="keyName"
              option-value="keyId"
              label="Key"
              :rules="rules.keyPairId"
          ></fr-autocomplete>
        </fr-stack>
      </fr-form>
    </fr-dialog>

  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useKeysStore } from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrDataTable, FrDialog, FrForm, FrIconBtn, FrPage,
  FrStack, FrTextField,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { required } from "@/utils/rules";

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
      rules: {
        applicationName: [required('Name')],
        applicationUrl: [required('Url')],
        scope: [required('Scope')],
        keyPairId: [required('Key')],
      },
      form: {
        applicationName: '',
        applicationUrl: '',
        scope: '',
        keyPairId: '',
      },
      columns: [
        { label: 'Application Name', key: 'applicationName' },
        { label: 'Application Url', key: 'applicationUrl' },
        { label: 'Scope', key: 'scope' },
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
        scope: '',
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