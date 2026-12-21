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
        <!-- Keys are generated on their application's Keys tab -->
        <template #actions>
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
  </fr-page>
</template>

<script>
import { useKeysStore } from "@/store";
import { mapActions, mapState } from "pinia";
import {
  FrBtn, FrCard, FrChip, FrDataTable, FrIconBtn, FrInline, FrPage, formatDateTime,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";

export default {
  name: "KeysAdmin",
  components: {
    LoadErrors, FrBtn, FrCard, FrChip, FrDataTable, FrIconBtn, FrInline, FrPage,
  },

  data() {
    return {
      // Expired means before the list last loaded
      loadedAt: new Date(),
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
    ]),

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