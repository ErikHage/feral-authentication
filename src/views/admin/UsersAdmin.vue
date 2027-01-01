<template>
  <fr-page>
    <LoadErrors :messages="[shownUsersLoadError]"/>
    <fr-card padding="none">
      <fr-data-table
          :columns="columns"
          :items="shownUsers"
          item-value="userId"
          :loading="shownUsersLoading"
          :empty-text="search || status ? 'No user matches' : undefined"
      >
        <template #top>
          <fr-inline wrap align="end" class="filters">
            <fr-text-field
                :model-value="searchText"
                class="search"
                label="Search users"
                clearable
                @update:model-value="typeSearch"
            />
            <fr-chip-group
                :model-value="status"
                aria-label="Status"
                class="chips"
                :options="userStatuses"
                option-label="label"
                option-value="value"
                clearable
                emphasize-selected
                @update:model-value="setStatus"
            />
          </fr-inline>
        </template>
        <template #actions>
          <fr-btn @click="openDialog()">Add</fr-btn>
          <fr-btn @click="refreshData()">Refresh</fr-btn>
        </template>
        <!-- The icons alone don't say what they do, so each has a tooltip -->
        <!-- Shown in local time; sorted by the service's value, which sorts as time does -->
        <template #cell.lastLogin="{ item }">{{ formatDateTime(item.lastLogin) }}</template>
        <!-- Suspending is rare, so a chip marks it rather than a column of its own -->
        <template #cell.username="{ item }">
          <fr-inline gap="small">
            <span>{{ item.username }}</span>
            <fr-chip v-if="item.isSuspended === 'Y'" color="danger" size="small" label="Suspended"/>
          </fr-inline>
        </template>
        <template #cell.actions="{ item }">
          <fr-tooltip text="Details">
            <fr-icon-btn icon="mdi-information-outline" :label="`Details of ${item.username}`" :to="`/admin/users/${item.userId}`"/>
          </fr-tooltip>
          <fr-tooltip text="Manage access">
            <fr-icon-btn icon="mdi-account-key" :label="`Manage access of ${item.username}`" :to="`/admin/authorization/${item.userId}`"/>
          </fr-tooltip>
          <fr-tooltip text="Sessions">
            <fr-icon-btn icon="mdi-devices" :label="`Sessions of ${item.username}`" :to="`/admin/users/${item.userId}/sessions`"/>
          </fr-tooltip>
        </template>
      </fr-data-table>
    </fr-card>

    <fr-dialog
        v-model="dialog"
        title="Add User"
        confirm-text="Save"
        :confirm-disabled="!formValid"
        @cancel="closeDialog"
        @confirm="saveUser"
    >
      <fr-form ref="userForm" v-model="formValid">
        <fr-stack>
          <fr-text-field v-model="form.firstName" label="First Name" required></fr-text-field>
          <fr-text-field v-model="form.lastName" label="Last Name" required></fr-text-field>
          <fr-text-field v-model="form.email" label="Email" required></fr-text-field>
          <fr-text-field v-model="form.username" label="Username" required></fr-text-field>
          <fr-text-field
              v-model="form.password"
              required
              :rules="newPasswordRules"
              :end-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'"
              :type="showPassword ? 'text' : 'password'"
              label="Password"
              counter
              @end-icon-click="showPassword = !showPassword"
          ></fr-text-field>
          <fr-checkbox
              v-model="form.mustChangePassword"
              label="Ask them to choose a new password at first sign-in"
          />
        </fr-stack>
      </fr-form>
    </fr-dialog>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";
import { useUsersStore } from "@/store";
import {
  FrBtn, FrCard, FrCheckbox, FrChip, FrChipGroup, FrDataTable, FrDialog, FrForm, FrIconBtn, FrInline, FrPage,
  FrStack, FrTextField, FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import LoadErrors from "@/components/LoadErrors.vue";
import { newPasswordRules } from "@/utils/passwords";
import {
  debounce, queryWith, rememberListQuery, SEARCH_DELAY_MS, searchFromQuery, statusFromQuery, userStatuses,
} from "@/utils/list-filters";

export default {
  name: "UsersAdmin",

  components: {
    LoadErrors, FrBtn, FrCard, FrCheckbox, FrChip, FrChipGroup, FrDataTable, FrDialog, FrForm, FrIconBtn,
    FrInline, FrPage, FrStack, FrTextField, FrTooltip,
  },

  data() {
    return {
      userStatuses,
      // What the search field shows: the URL catches up once typing pauses
      searchText: searchFromQuery(this.$route.query),
      dialog: false,
      showPassword: false,
      newPasswordRules,
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      form: {
        firstName: '',
        lastName: '',
        username: '',
        password: '',
        email: '',
        mustChangePassword: true,
      },
      columns: [
        { label: 'First Name', key: 'firstName' },
        { label: 'Last Name', key: 'lastName' },
        { label: 'Username', key: 'username' },
        { label: 'Email', key: 'email' },
        { label: 'Last Login', key: 'lastLogin' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
    };
  },

  computed: {
    ...mapState(useUsersStore, [
        'shownUsers', 'shownUsersLoading', 'shownUsersLoadError',
    ]),

    search() {
      return searchFromQuery(this.$route.query);
    },

    status() {
      return statusFromQuery(this.$route.query);
    },

    filters() {
      return { search: this.search, status: this.status };
    },
  },

  watch: {
    filters() {
      this.refreshData();
    },
  },

  methods: {
    formatDateTime,

    ...mapActions(useUsersStore, [
      'fetchShownUsers',
      'addUser',
    ]),

    refreshData() {
      return this.fetchShownUsers(this.filters);
    },
    // Clearing the field gives null
    typeSearch(text) {
      this.searchText = text ?? '';
      this.applySearch();
    },
    // At once: a click is not a keystroke, so there is nothing to wait for.
    // Replaces the URL rather than adding to its history, so Back leaves the page
    setStatus(status) {
      this.$router.replace({ query: queryWith(this.$route.query, { status }) });
    },
    async openDialog() {
      this.resetForm();
      this.dialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.userForm.resetValidation();
    },
    closeDialog() {
      this.dialog = false;
    },
    resetForm() {
      this.form = {
        firstName: '',
        lastName: '',
        username: '',
        password: '',
        email: '',
        // Asking for their own by default: the admin has seen this one
        mustChangePassword: true,
      };
    },
    async saveUser() {
      const valid = await this.$refs.userForm.validate();
      if (valid) {
        await this.addUser(this.form);
        this.closeDialog();
        await this.refreshData();
      }
    },
  },

  created() {
    this.applySearch = debounce(() => {
      this.$router.replace({ query: queryWith(this.$route.query, { search: this.searchText }) });
    }, SEARCH_DELAY_MS);
  },

  mounted() {
    this.refreshData();
  },

  // Kept as the filters change, so the crumb back to this list from a page under it keeps them
  beforeRouteUpdate(to) {
    rememberListQuery('UsersAdmin', to.query);
  },

  beforeRouteEnter(to) {
    rememberListQuery('UsersAdmin', to.query);
  },

  // A search still waiting would otherwise change the next page's URL
  beforeUnmount() {
    this.applySearch.cancel();
  },
}
</script>

<style scoped>
/* The header bar has no title, so the filters take its width, the search the most of it */
.filters {
  flex: 1 1 auto;
}

.search {
  flex: 0 1 32rem;
  min-width: 16rem;
}

/* Level with the field's middle, not the label's */
.chips {
  margin-bottom: 4px;
}
</style>