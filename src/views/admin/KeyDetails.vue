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
          <DetailValue label="Key Id"><fr-copy-field :text="keyDetails.keyId"/></DetailValue>
          <DetailValue label="Key Name"><fr-text>{{ keyDetails.keyName }}</fr-text></DetailValue>
          <!-- By its name, linked to its page; by its id if the applications don't list it -->
          <DetailValue label="Application">
            <fr-btn v-if="application" variant="text" :to="`/admin/applications/${application.applicationId}`">
              {{ application.applicationName }}
            </fr-btn>
            <fr-text v-else>{{ keyDetails.applicationId }}</fr-text>
          </DetailValue>
          <DetailValue label="Status"><fr-text>{{ status }}</fr-text></DetailValue>
          <DetailValue label="Algorithm"><fr-text>{{ keyDetails.algorithm }}</fr-text></DetailValue>
          <DetailValue label="Expiration">
            <fr-inline gap="small" wrap>
              <fr-text>{{ formatDateTime(keyDetails.expiration) }}</fr-text>
              <fr-chip v-if="expired" color="danger" size="small" label="Expired"/>
              <fr-chip v-else-if="expiresSoon" color="warning" size="small" label="Expires soon"/>
            </fr-inline>
          </DetailValue>
          <fr-code-block label="Public Key" copyable>{{ keyDetails.publicKey }}</fr-code-block>
        </fr-stack>
      </fr-card>
    </template>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useKeysStore } from "@/store";
import {
  FrBtn, FrCard, FrChip, FrCodeBlock, FrCopyField, FrInline, FrPage, FrStack, FrText, formatDateTime,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";
import { expiryWarningOf, keyStatus } from "@/utils/keys";

/**
 * One key pair, read by its id: its details, the application it belongs
 * to and its part there, and its public key. Nothing here changes the key:
 * that is done on its application's Keys tab.
 */
export default {
  name: "KeyDetails",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChip, FrCodeBlock, FrCopyField, FrInline, FrPage, FrStack, FrText,
  },

  data() {
    return {
      // Expired means before the page loaded: it doesn't change while it's open
      loadedAt: new Date(),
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

    // Only of the key its application signs with: another key's expiry stops nothing
    expiresSoon() {
      return this.status === 'Current' && expiryWarningOf(this.keyDetails, this.loadedAt) === 'expiring';
    },

    application() {
      return this.applications.find(each => each.applicationId === this.keyDetails.applicationId) ?? null;
    },

    // Unknown while the applications aren't loaded, since only they say which key is which
    status() {
      if (!this.application) {
        return 'Unknown';
      }
      return keyStatus(this.keyDetails, this.application, this.loadedAt) ?? 'Not in use';
    },
  },

  methods: {
    formatDateTime,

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
