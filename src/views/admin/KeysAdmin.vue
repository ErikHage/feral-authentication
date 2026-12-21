<template>
  <fr-page>
    <LoadErrors :messages="[keysLoadError, applicationsLoadError]"/>

    <fr-card padding="none">
      <fr-data-table
          title="Manage Keys"
          :columns="columns"
          :items="shownKeys"
          item-value="keyId"
          :empty-text="filtering ? 'No key matches these filters' : 'No keys yet'"
      >
        <!-- Keys are generated on their application's Keys tab -->
        <template #actions>
          <fr-btn @click="refresh">Refresh</fr-btn>
        </template>
        <!-- Each narrows the list as it is set: every key is loaded, so nothing is asked of the service -->
        <template #top>
          <fr-inline wrap>
            <fr-text-field v-model="nameFilter" label="Name" size="small" clearable width="14rem"/>
            <fr-autocomplete
                v-model="applicationFilter"
                :options="sortedApplications"
                option-label="applicationName"
                option-value="applicationId"
                label="Application"
                size="small"
                clearable
                width="16rem"
            />
            <fr-chip-group v-model="algorithmFilter" :options="algorithms" aria-label="Algorithm" clearable/>
            <fr-chip-group v-model="expiryFilter" :options="expiries" aria-label="Expiry" clearable/>
          </fr-inline>
        </template>
        <!-- By its name, linked to its page; by its id if the applications don't list it -->
        <template #cell.applicationName="{ item }">
          <fr-btn v-if="item.applicationName" variant="text" :to="`/admin/applications/${item.applicationId}`">
            {{ item.applicationName }}
          </fr-btn>
          <span v-else>{{ item.applicationId }}</span>
        </template>
        <!-- Shown in local time; sorted by the service's value, which sorts as time does -->
        <template #cell.expiration="{ item }">
          <fr-inline>
            <span>{{ formatDateTime(item.expiration) }}</span>
            <fr-chip v-if="hasExpired(item.expiration, loadedAt)" color="danger" size="small" label="Expired"/>
            <fr-chip v-else-if="item.expiresSoon" color="warning" size="small" label="Expires soon"/>
          </fr-inline>
        </template>
        <template #cell.actions="{ item }">
          <fr-icon-btn icon="mdi-information-outline" :label="`Details of ${item.keyName}`" :to="`/admin/keys/${item.keyId}`"/>
        </template>
      </fr-data-table>
    </fr-card>
  </fr-page>
</template>

<script>
import { useApplicationsStore, useKeysStore } from "@/store";
import { mapActions, mapState } from "pinia";
import {
  FrAutocomplete, FrBtn, FrCard, FrChip, FrChipGroup, FrDataTable, FrIconBtn, FrInline, FrPage, FrTextField,
  formatDateTime,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";
import { expiryWarningOf } from "@/utils/keys";

export default {
  name: "KeysAdmin",
  components: {
    LoadErrors, FrAutocomplete, FrBtn, FrCard, FrChip, FrChipGroup, FrDataTable, FrIconBtn, FrInline, FrPage,
    FrTextField,
  },

  data() {
    return {
      // Expired means before the list last loaded
      loadedAt: new Date(),
      // Empty, or null when cleared: either shows every key
      nameFilter: '',
      applicationFilter: null,
      algorithmFilter: null,
      expiryFilter: null,
      algorithms: ['EdDSA', 'RS256'],
      // Expires soon is only of a key an application signs with: another key's expiry stops nothing
      expiries: ['Expired', 'Expires soon', 'Not expired'],
      columns: [
        { label: 'Key Id', key: 'keyId' },
        { label: 'Key Name', key: 'keyName' },
        { label: 'Application', key: 'applicationName' },
        { label: 'Algorithm', key: 'algorithm' },
        { label: 'Expiration', key: 'expiration' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
    };
  },

  computed: {
    ...mapState(useKeysStore, [
      'availableKeys', 'keysLoadError',
    ]),

    ...mapState(useApplicationsStore, [
      'applications', 'applicationsLoadError',
    ]),

    sortedApplications() {
      return [...this.applications].sort((a, b) => a.applicationName.localeCompare(b.applicationName));
    },

    filtering() {
      return !!this.nameFilter || !!this.applicationFilter || !!this.algorithmFilter || !!this.expiryFilter;
    },

    // Each key with its application's name, to show and sort by, and whether it is a current key that expires
    // soon; then only those every filter set lets through
    shownKeys() {
      const names = new Map(this.applications.map(each => [each.applicationId, each.applicationName]));
      const current = new Set(this.applications.map(each => each.keyPairId));
      const name = (this.nameFilter ?? '').trim().toLowerCase();
      return this.availableKeys
          .map(key => ({
            ...key,
            applicationName: names.get(key.applicationId) ?? '',
            expiresSoon: current.has(key.keyId) && expiryWarningOf(key, this.loadedAt) === 'expiring',
          }))
          .filter(key => !name || key.keyName.toLowerCase().includes(name))
          .filter(key => !this.applicationFilter || key.applicationId === this.applicationFilter)
          .filter(key => !this.algorithmFilter || key.algorithm === this.algorithmFilter)
          .filter(key => this.matchesExpiry(key));
    },
  },

  methods: {
    formatDateTime,
    hasExpired,

    matchesExpiry(key) {
      const expired = hasExpired(key.expiration, this.loadedAt);
      switch (this.expiryFilter) {
        case 'Expired': return expired;
        case 'Expires soon': return key.expiresSoon;
        case 'Not expired': return !expired;
        default: return true;
      }
    },

    ...mapActions(useKeysStore, [
      'fetchKeys',
    ]),

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
    ]),

    async refresh() {
      this.loadedAt = new Date();
      await Promise.all([ this.fetchKeys(), this.fetchApplications() ]);
    }
  },

  mounted() {
    this.refresh();
  },
}
</script>

<style scoped>
</style>