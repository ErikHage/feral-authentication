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
          <fr-tooltip text="Edit">
            <fr-icon-btn icon="mdi-pencil" :label="`Edit ${item.username}`" @click="openDialog(item)"/>
          </fr-tooltip>
          <fr-tooltip v-if="item.isSuspended === 'Y'" text="Reinstate">
            <fr-icon-btn
                icon="mdi-account-check"
                :label="`Reinstate ${item.username}`"
                @click="reinstateUserById(item.userId)"
            />
          </fr-tooltip>
          <fr-tooltip v-else text="Suspend">
            <fr-icon-btn
                icon="mdi-account-cancel"
                :label="`Suspend ${item.username}`"
                @click="openSuspendDialog(item)"
            />
          </fr-tooltip>
          <fr-tooltip text="Delete">
            <fr-icon-btn icon="mdi-delete" :label="`Delete ${item.username}`" @click="openDeleteDialog(item)"/>
          </fr-tooltip>
        </template>
      </fr-data-table>
    </fr-card>

    <fr-dialog
        v-model="dialog"
        :title="isEditMode ? 'Edit User' : 'Add User'"
        confirm-text="Save"
        :confirm-disabled="!formValid"
        @cancel="closeDialog"
        @confirm="saveUser"
    >
      <fr-form ref="userForm" v-model="formValid">
        <fr-stack>
          <!-- Editing changes only the name: the service updates nothing else, so the rest is text -->
          <template v-if="isEditMode">
            <DetailValue label="Email"><fr-text>{{ form.email }}</fr-text></DetailValue>
            <DetailValue label="Username"><fr-text>{{ form.username }}</fr-text></DetailValue>
          </template>
          <fr-text-field v-model="form.firstName" label="First Name" required></fr-text-field>
          <fr-text-field v-model="form.lastName" label="Last Name" required></fr-text-field>
          <template v-if="!isEditMode">
            <fr-text-field v-model="form.email" label="Email" required></fr-text-field>
            <fr-text-field v-model="form.username" label="Username" required></fr-text-field>
          </template>
          <fr-text-field
              v-if="!isEditMode"
              v-model="form.password"
              required
              :rules="newPasswordRules"
              :end-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'"
              :type="showPassword ? 'text' : 'password'"
              label="Password"
              counter
              @end-icon-click="showPassword = !showPassword"
          ></fr-text-field>
        </fr-stack>
      </fr-form>
    </fr-dialog>

    <fr-dialog
        v-model="suspendDialog"
        title="Suspend User"
        confirm-text="Suspend"
        confirm-color="danger"
        @cancel="closeSuspendDialog"
        @confirm="suspendUserById(userToSuspend?.userId)"
    >
      <fr-stack>
        <fr-table>
          <tbody>
          <tr>
            <th>Username</th>
            <td>{{ this.userToSuspend?.username }}</td>
          </tr>
          </tbody>
        </fr-table>
        <fr-text color="danger">They are signed out of every application, and can't sign in until reinstated.</fr-text>
      </fr-stack>
    </fr-dialog>

    <fr-dialog
        v-model="deleteDialog"
        title="Delete User"
        confirm-text="Delete"
        confirm-color="danger"
        @cancel="closeDeleteDialog"
        @confirm="deleteUserById(userToDelete?.userId)"
    >
      <fr-stack>
        <fr-table>
          <tbody>
          <tr>
            <th>Username</th>
            <td>{{ this.userToDelete?.username }}</td>
          </tr>
          </tbody>
        </fr-table>
        <fr-text color="danger">Are you sure? This cannot be undone!</fr-text>
      </fr-stack>
    </fr-dialog>
  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";
import { useUsersStore } from "@/store";
import {
  FrBtn, FrCard, FrChipGroup, FrDataTable, FrDialog, FrForm, FrIconBtn, FrInline, FrPage, FrStack, FrTable,
  FrText, FrTextField, FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { newPasswordRules } from "@/utils/passwords";
import {
  debounce, queryWith, rememberListQuery, SEARCH_DELAY_MS, searchFromQuery, statusFromQuery, userStatuses,
} from "@/utils/list-filters";

export default {
  name: "UsersAdmin",

  components: {
    DetailValue, LoadErrors, FrBtn, FrCard, FrChipGroup, FrDataTable, FrDialog, FrForm, FrIconBtn,
    FrInline, FrPage, FrStack, FrTable, FrText, FrTextField, FrTooltip,
  },

  data() {
    return {
      userStatuses,
      // What the search field shows: the URL catches up once typing pauses
      searchText: searchFromQuery(this.$route.query),
      dialog: false,
      deleteDialog: false,
      userToDelete: null,
      suspendDialog: false,
      userToSuspend: null,
      showPassword: false,
      newPasswordRules,
      isEditMode: false,
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      form: {
        userId: '',
        firstName: '',
        lastName: '',
        username: '',
        password: '',
        email: '',
      },
      columns: [
        { label: 'First Name', key: 'firstName' },
        { label: 'Last Name', key: 'lastName' },
        { label: 'Username', key: 'username' },
        { label: 'Email', key: 'email' },
        { label: 'Last Login', key: 'lastLogin' },
        { label: 'Suspended', key: 'isSuspended' },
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
      'updateUser',
      'deleteUser',
      'suspendUser',
      'reinstateUser',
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
    async openDialog(user) {
      if (user) {
        this.form = {
          userId: user.userId,
          firstName: user.firstName,
          lastName: user.lastName,
          username: user.username,
          password: '',
          email: user.email,
        };
        this.isEditMode = true;
      } else {
        this.resetForm();
        this.isEditMode = false;
      }
      this.dialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.userForm.resetValidation();
    },
    closeDialog() {
      this.dialog = false;
    },
    openDeleteDialog(user) {
      this.deleteDialog = true;
      this.userToDelete = user;
    },
    closeDeleteDialog() {
      this.deleteDialog = false;
      this.userToDelete = null;
    },
    openSuspendDialog(user) {
      this.suspendDialog = true;
      this.userToSuspend = user;
    },
    closeSuspendDialog() {
      this.suspendDialog = false;
      this.userToSuspend = null;
    },
    async suspendUserById(userId) {
      await this.suspendUser(userId);
      this.closeSuspendDialog();
      await this.refreshData();
    },
    // Harmless, so it needs no dialog
    async reinstateUserById(userId) {
      await this.reinstateUser(userId);
      await this.refreshData();
    },
    resetForm() {
      this.form = {
        userId: '',
        firstName: '',
        lastName: '',
        username: '',
        password: '',
        email: '',
      };
    },
    async saveUser() {
      const valid = await this.$refs.userForm.validate();
      if (valid) {
        if (this.isEditMode) {
          await this.updateUser(this.form);
        } else {
          await this.addUser(this.form);
        }
        this.closeDialog();
        await this.refreshData();
      }
    },
    async deleteUserById(userId) {
      await this.deleteUser(userId);
      this.closeDeleteDialog();
      await this.refreshData();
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