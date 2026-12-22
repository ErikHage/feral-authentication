<template>
  <fr-page>
    <LoadErrors :messages="[shownApplicationsLoadError]"/>
    <fr-card padding="none">
      <fr-data-table
          title="Manage Applications"
          :columns="columns"
          :items="shownApplications"
          item-value="applicationId"
          :loading="shownApplicationsLoading"
          :empty-text="search ? 'No application matches' : undefined"
      >
        <template #top>
          <fr-text-field
              :model-value="searchText"
              label="Search applications"
              size="small"
              clearable
              @update:model-value="typeSearch"
          />
        </template>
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
import { debounce, queryWith, rememberListQuery, SEARCH_DELAY_MS, searchFromQuery } from "@/utils/list-filters";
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
      // What the search field shows: the URL catches up once typing pauses
      searchText: searchFromQuery(this.$route.query),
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
      'shownApplications', 'shownApplicationsLoading', 'shownApplicationsLoadError',
    ]),

    search() {
      return searchFromQuery(this.$route.query);
    },

    keyName: {
      get() {
        return this.typedKeyName ?? (this.form.applicationName ? nextKeyName(this.form.applicationName, []) : '');
      },
      set(keyName) {
        this.typedKeyName = keyName;
      },
    },
  },

  watch: {
    search() {
      this.refreshData();
    },
  },

  methods: {
    futureExpirationRule,

    ...mapActions(useApplicationsStore, [
      'fetchShownApplications',
      'createApplication',
    ]),

    async refreshData() {
      await this.fetchShownApplications({ search: this.search });
    },

    // Clearing the field gives null
    typeSearch(text) {
      this.searchText = text ?? '';
      this.applySearch();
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

  created() {
    // Replaces the URL rather than adding to its history, so Back leaves the page
    this.applySearch = debounce(() => {
      this.$router.replace({ query: queryWith(this.$route.query, { search: this.searchText }) });
    }, SEARCH_DELAY_MS);
  },

  mounted() {
    this.refreshData();
  },

  // Kept as the filters change, so the crumb back to this list from a page under it keeps them
  beforeRouteUpdate(to) {
    rememberListQuery('ApplicationsAdmin', to.query);
  },

  beforeRouteEnter(to) {
    rememberListQuery('ApplicationsAdmin', to.query);
  },

  // A search still waiting would otherwise change the next page's URL
  beforeUnmount() {
    this.applySearch.cancel();
  },
}
</script>

<style scoped>

</style>