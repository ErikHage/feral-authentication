<template>
  <fr-page title="Key Details">
    <LoadErrors :messages="[keyDetailsLoadError, applicationsLoadError]"/>

    <fr-card v-if="keyNotFound">
      <fr-text>No key with this id</fr-text>
    </fr-card>

    <template v-else-if="keyDetails">
      <fr-card>
        <fr-stack>
          <!-- Nothing here can be changed, so each value is text under its label, not a field -->
          <fr-grid :min-item-width="160">
            <DetailValue label="Key Id"><fr-text>{{ keyDetails.keyId }}</fr-text></DetailValue>
            <DetailValue label="Key Name"><fr-text>{{ keyDetails.keyName }}</fr-text></DetailValue>
            <DetailValue label="Algorithm"><fr-text>{{ keyDetails.algorithm }}</fr-text></DetailValue>
            <DetailValue label="Expiration">
              <fr-inline gap="small" wrap>
                <fr-text>{{ localTime(keyDetails.expiration) }}</fr-text>
                <fr-chip v-if="expired" color="danger" size="small" label="Expired"/>
              </fr-inline>
            </DetailValue>
          </fr-grid>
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
  FrBtn, FrCard, FrChip, FrCodeBlock, FrDataTable, FrGrid, FrInline, FrPage, FrStack, FrText,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired, localTime } from "@/utils/dates";

/**
 * One key pair, read by its id: its details, its public key, and the
 * applications that sign with it or were rotated off it. Nothing here
 * changes the key.
 */
export default {
  name: "KeyDetails",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCodeBlock, FrDataTable, FrGrid, FrInline, FrPage,
    FrStack, FrText,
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
