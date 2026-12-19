<template>
  <fr-page title="Key Details">
    <LoadErrors :messages="[keyDetailsLoadError, applicationsLoadError]"/>

    <fr-card v-if="keyNotFound">
      <fr-text>No key with this id</fr-text>
    </fr-card>

    <template v-else-if="keyDetails">
      <fr-card>
        <fr-stack>
          <fr-text-field disabled :model-value="keyDetails.keyId" label="Key Id"></fr-text-field>
          <fr-text-field disabled :model-value="keyDetails.keyName" label="Key Name"></fr-text-field>
          <fr-text-field disabled :model-value="keyDetails.algorithm" label="Algorithm"></fr-text-field>
          <fr-inline>
            <fr-text-field disabled :model-value="localTime(keyDetails.expiration)" label="Expiration"></fr-text-field>
            <fr-chip v-if="expired" color="danger" label="Expired"/>
          </fr-inline>
          <fr-code-block label="Public Key">{{ keyDetails.publicKey }}</fr-code-block>
        </fr-stack>
      </fr-card>

      <fr-card padding="none">
        <fr-data-table
            title="Applications"
            :columns="usageColumns"
            :items="usages"
            item-value="applicationId"
            empty-text="No application uses this key"
        >
          <template #cell.applicationName="{ item }">
            <fr-btn variant="text" :to="`/admin/applications/${item.applicationId}`">{{ item.applicationName }}</fr-btn>
          </template>
        </fr-data-table>
      </fr-card>
    </template>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useKeysStore } from "@/store";
import {
  FrBtn, FrCard, FrChip, FrCodeBlock, FrDataTable, FrInline, FrPage, FrStack, FrText, FrTextField,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired, localTime } from "@/utils/dates";

/**
 * One key pair, read by its id: its fields, its public key, and the
 * applications that sign with it or were rotated off it. Nothing here
 * changes the key.
 */
export default {
  name: "KeyDetails",

  components: {
    LoadErrors, FrBtn, FrCard, FrChip, FrCodeBlock, FrDataTable, FrInline, FrPage, FrStack, FrText,
    FrTextField,
  },

  data() {
    return {
      // Expired means before the page loaded: it doesn't change while it's open
      loadedAt: new Date(),
      usageColumns: [
        { label: 'Application', key: 'applicationName' },
        { label: 'Use', key: 'use' },
      ],
    };
  },

  computed: {
    ...mapState(useKeysStore, [
      'keyDetails', 'keyDetailsLoadError', 'keyNotFound',
    ]),

    ...mapState(useApplicationsStore, [
      'applications', 'applicationsLoadError',
    ]),

    keyId() {
      return this.$route.params.keyId;
    },

    expired() {
      return hasExpired(this.keyDetails.expiration, this.loadedAt);
    },

    // An application signs with its current key, and still verifies with the one it was rotated off
    usages() {
      return this.applications.flatMap(application => {
        if (application.keyPairId === this.keyId) {
          return [{ ...application, use: 'Current' }];
        }
        if (application.previousKeyPairId === this.keyId) {
          return [{ ...application, use: 'Previous' }];
        }
        return [];
      });
    },
  },

  methods: {
    localTime,

    ...mapActions(useKeysStore, [
      'fetchKey',
    ]),

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
    ]),

    async refreshData() {
      this.loadedAt = new Date();
      await Promise.all([ this.fetchKey(this.keyId), this.fetchApplications() ]);
    },
  },

  watch: {
    // Another key's page reuses this one
    keyId() {
      this.refreshData();
    },
  },

  mounted() {
    this.refreshData();
  },
}
</script>
