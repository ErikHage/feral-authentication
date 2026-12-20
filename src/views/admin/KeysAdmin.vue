<template>
  <fr-page>
    <LoadErrors :messages="[keysLoadError]"/>

    <fr-card padding="none">
      <fr-data-table
          title="Manage Keys"
          :columns="columns"
          :items="availableKeys"
          item-value="keyId"
      >
        <template #actions>
          <fr-btn @click="openGenerateDialog">Generate</fr-btn>
          <fr-btn @click="refresh">Refresh</fr-btn>
        </template>
        <!-- Shown in local time; sorted by the service's value, which sorts as time does -->
        <template #cell.expiration="{ item }">
          <fr-inline>
            <span>{{ formatDateTime(item.expiration) }}</span>
            <fr-chip v-if="hasExpired(item.expiration, loadedAt)" color="danger" size="small" label="Expired"/>
          </fr-inline>
        </template>
        <template #cell.actions="{ item }">
          <fr-icon-btn icon="mdi-information-outline" :label="`Details of ${item.keyName}`" :to="`/admin/keys/${item.keyId}`"/>
        </template>
      </fr-data-table>
    </fr-card>

    <fr-dialog
        v-model="generateDialog"
        title="Generate Key"
        persistent
        confirm-text="Generate"
        :confirm-disabled="!formValid"
        @cancel="closeGenerateDialog"
        @confirm="generate"
    >
      <fr-form ref="generateForm" v-model="formValid">
        <fr-stack>
          <fr-text-field
              v-model="keyName"
              label="Key Name"
              required
          ></fr-text-field>

          <fr-text-field
              v-model="expiration"
              label="Expiration Date"
              required
              type="datetime-local"
          ></fr-text-field>

          <fr-segmented-control
              v-model="algorithm"
              :options="algorithms"
              label="Algorithm"
          ></fr-segmented-control>
        </fr-stack>
      </fr-form>
    </fr-dialog>
  </fr-page>
</template>

<script>
import { useKeysStore } from "@/store";
import { mapActions, mapState } from "pinia";
import {
  FrBtn, FrCard, FrChip, FrDataTable, FrDialog, FrForm, FrIconBtn, FrInline, FrPage, FrSegmentedControl,
  FrStack, FrTextField, formatDateTime,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";

export default {
  name: "KeysAdmin",
  components: {
    LoadErrors, FrBtn, FrCard, FrChip, FrDataTable, FrDialog, FrForm, FrIconBtn, FrInline, FrPage,
    FrSegmentedControl, FrStack, FrTextField,
  },

  data() {
    return {
      generateDialog: false,
      // Expired means before the list last loaded
      loadedAt: new Date(),
      keyToDelete: null,
      keyName: '',
      expiration: '',
      // What the key pair signs with. RS256 is the service's own default
      algorithm: 'RS256',
      algorithms: ['RS256', 'EdDSA'],
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      columns: [
        { label: 'Key Id', key: 'keyId' },
        { label: 'Key Name', key: 'keyName' },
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
  },

  methods: {
    formatDateTime,
    hasExpired,

    ...mapActions(useKeysStore, [
      'fetchKeys',
      'generateKey',
    ]),

    resetForm() {
      this.keyName = '';
      this.expiration = '';
      this.algorithm = 'RS256';
    },

    async openGenerateDialog() {
      this.resetForm();
      this.generateDialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.generateForm.resetValidation();
    },

    closeGenerateDialog() {
      this.generateDialog = false;
    },

    async generate() {
      const valid = await this.$refs.generateForm.validate();
      if (!valid) {
        return;
      }
      await this.generateKey(this.keyName, this.expiration, this.algorithm);
      this.closeGenerateDialog();
      await this.refresh();
    },

    async refresh() {
      this.loadedAt = new Date();
      await this.fetchKeys();
    }
  },

  mounted() {
    this.refresh();
  },
}
</script>

<style scoped>
</style>