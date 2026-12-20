<template>
  <fr-page>
    <LoadErrors :messages="[auditLoadError]"/>

    <fr-card padding="none">
      <fr-table
          class="audit-table"
          label="Audit events, newest first"
          :items="events"
          item-value="eventId"
          :loading="loading"
          empty-text="No events match these filters"
      >
        <template #actions>
          <fr-btn @click="load">Refresh</fr-btn>
        </template>
        <template #top>
          <fr-inline wrap>
            <fr-autocomplete
                :model-value="filters.actorId ?? null"
                :options="users"
                option-label="username"
                option-value="userId"
                label="Who"
                clearable
                width="14rem"
                @update:model-value="setFilters({ actorId: $event })"
            />
            <fr-select
                :model-value="filters.action ?? null"
                :options="actions"
                option-label="title"
                option-value="value"
                label="Action"
                clearable
                width="16rem"
                @update:model-value="setFilters({ action: $event })"
            />
            <fr-select
                :model-value="filters.targetType ?? null"
                :options="targetTypes"
                option-label="title"
                option-value="value"
                label="Target type"
                clearable
                width="12rem"
                @update:model-value="setFilters({ targetType: $event, targetId: null })"
            />
            <fr-date-range-field
                :model-value="dayRange"
                label="Dates"
                clearable
                width="16rem"
                @update:model-value="setDayRange"
            />
            <fr-chip
                v-if="filters.targetId"
                removable
                :label="`${targetTypeTitle(filters.targetType)}: ${targetLabel}`"
                @remove="setFilters({ targetId: null })"
            />
          </fr-inline>
        </template>
        <template #head>
          <th class="when">When</th>
          <th class="who">Who</th>
          <th class="action">Action</th>
          <th class="target">Target</th>
          <th class="details">Details</th>
        </template>
        <template #row="{ item }">
          <tr>
            <td>{{ formatDateTime(item.occurredAt) }}</td>
            <td>{{ item.actorUsername }}</td>
            <td>{{ actionTitle(item.action) }}</td>
            <td>
              <fr-inline gap="small" wrap>
                <fr-btn
                    variant="text"
                    size="small"
                    :aria-label="`Show only the events of ${item.targetLabel}`"
                    @click="setFilters({ targetType: item.targetType, targetId: item.targetId })"
                >{{ item.targetLabel }}</fr-btn>
                <fr-chip size="small" :label="targetTypeTitle(item.targetType)"/>
              </fr-inline>
            </td>
            <td>{{ detailsLine(item) }}</td>
          </tr>
        </template>
      </fr-table>
    </fr-card>

    <fr-inline v-if="nextCursor" justify="center" class="mt-4">
      <fr-btn variant="tonal" :disabled="loading" @click="showMore">Show more</fr-btn>
    </fr-inline>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";
import { useAuditStore, useUsersStore } from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrChip, FrDateRangeField, FrInline, FrPage, FrSelect, FrTable, formatDateTime,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import {
  actions, actionTitle, detailsLine, filtersFromQuery, serviceFilters, targetTypes, targetTypeTitle,
} from "@/utils/audit";

export default {
  name: "AuditLog",
  components: {
    LoadErrors, FrAutocomplete, FrBtn, FrCard, FrChip, FrDateRangeField, FrInline, FrPage, FrSelect, FrTable,
  },

  data() {
    return {
      actions,
      targetTypes,
    };
  },

  computed: {
    ...mapState(useAuditStore, ['events', 'nextCursor', 'loading', 'auditLoadError']),
    ...mapState(useUsersStore, ['users']),

    filters() {
      return filtersFromQuery(this.$route.query);
    },

    dayRange() {
      return this.filters.from ? [this.filters.from, this.filters.to] : [];
    },

    // Every event shown is the target's, so any of them names it. With none, only its id is known
    targetLabel() {
      return this.events[0]?.targetLabel ?? (this.loading ? 'loading' : this.filters.targetId);
    },
  },

  watch: {
    filters() {
      this.load();
    },
  },

  methods: {
    formatDateTime,
    actionTitle,
    targetTypeTitle,
    detailsLine,

    ...mapActions(useAuditStore, ['fetchEvents', 'fetchMoreEvents']),
    ...mapActions(useUsersStore, ['fetchUsers']),

    setFilters(changes) {
      const next = { ...this.filters, ...changes };
      const query = Object.fromEntries(Object.entries(next).filter(([, value]) => value));
      this.$router.replace({ query });
    },

    setDayRange(range) {
      const [from, to] = range ?? [];
      this.setFilters(from && to ? { from, to } : { from: null, to: null });
    },

    load() {
      return this.fetchEvents(serviceFilters(this.filters));
    },

    showMore() {
      return this.fetchMoreEvents(serviceFilters(this.filters));
    },
  },

  mounted() {
    this.load();
    this.fetchUsers();
  },
}
</script>

<style scoped>
/* Shares set by the headings, not the rows shown, so filtering and paging don't move the columns */
.audit-table :deep(table) {
  table-layout: fixed;
}

.audit-table :deep(td) {
  overflow-wrap: anywhere;
}

.when {
  width: 18%;
}

.who {
  width: 12%;
}

.action {
  width: 16%;
}

.target {
  width: 20%;
}

/* Its own share too: the empty row's one cell spans 1000 columns, which would otherwise share this one's */
.details {
  width: 34%;
}
</style>
