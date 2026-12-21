<template>
  <fr-page v-if="applicationDetails" title="Application Details">
    <LoadErrors :messages="[
      applicationsLoadError, keysLoadError, rolesLoadError, permissionsLoadError, applicationUsersLoadError, usersLoadError,
    ]"/>
    <!-- The tab is kept in the url, so a reload or a link opens the same one -->
    <fr-tabs v-model="tab" :options="tabs" label="Application">
      <template #default="{ tab: shown }">
        <fr-card v-if="shown === 'config'">
          <fr-form v-model="formValid">
            <fr-stack>
              <!-- An application keeps its id: it is text under its label, not a field -->
              <DetailValue label="Application Id"><fr-text>{{ applicationDetails.applicationId }}</fr-text></DetailValue>
              <fr-text-field
                  required
                  v-model="applicationDetails.applicationName"
                  label="Application Name"
              ></fr-text-field>
              <fr-text-field
                  required
                  v-model="applicationDetails.applicationUrl"
                  label="Application Landing Page"
              ></fr-text-field>
              <fr-text-field
                  v-model="applicationDetails.redirectUri"
                  label="Redirect URI"
                  hint="Where sign-in with PKCE returns, matched exactly. Empty turns it off"
              ></fr-text-field>
              <!-- Each key by its name, linked to its page; by its id if the keys don't list it -->
              <DetailValue v-for="row in keyRows" :key="row.label" :label="row.label">
                <fr-inline gap="small" wrap>
                  <fr-btn v-if="row.key" variant="text" :to="`/admin/keys/${row.keyId}`">{{ row.key.keyName }}</fr-btn>
                  <fr-text v-else>{{ row.keyId }}</fr-text>
                  <fr-chip v-if="row.key && hasExpired(row.key.expiration, loadedAt)" color="danger" label="Expired"/>
                </fr-inline>
              </DetailValue>
            </fr-stack>
          </fr-form>
          <template #actions>
            <fr-btn
                @click="openDialog">
              Rotate Key
            </fr-btn>
            <fr-btn
                @click="refreshData">
              Reset
            </fr-btn>
            <fr-btn
                :disabled="!formValid || !isChanged"
                @click="updateApplicationDetails">
              Save
            </fr-btn>
          </template>
        </fr-card>

        <fr-stack v-if="shown === 'authorization'">
          <fr-card padding="none">
            <fr-data-table
                title="Roles"
                :columns="roleColumns"
                :items="roles"
                item-value="roleId"
                :loading="rolesLoading"
            >
              <template #actions>
                <fr-btn aria-label="Add Role" @click="openRoleDialog()">Add</fr-btn>
              </template>
              <!-- The first few, in name order, and how many more: a long row would crowd the table -->
              <template #cell.permissions="{ item }">
                <fr-inline gap="small" wrap>
                  <fr-chip v-for="permission in item.permissions.slice(0, shownChips)" :key="permission.permissionId"
                           size="small" :label="permission.name"/>
                  <fr-tooltip v-if="item.permissions.length > shownChips"
                              :text="item.permissions.slice(shownChips).map(permission => permission.name).join(', ')">
                    <!-- Focusable, so the tooltip opens from the keyboard too -->
                    <fr-chip size="small" tabindex="0" :label="`+${item.permissions.length - shownChips} more`"/>
                  </fr-tooltip>
                </fr-inline>
              </template>
              <!-- Each icon has a tooltip, as on the Users page, which also lines them up -->
              <template #cell.actions="{ item }">
                <fr-tooltip text="Edit">
                  <fr-icon-btn icon="mdi-pencil" :label="`Edit ${item.name}`" @click="openRoleDialog(item)"/>
                </fr-tooltip>
                <fr-tooltip :text="isAdminRole(item) ? 'Every admin page needs this role' : 'Delete'">
                  <fr-icon-btn
                      icon="mdi-delete"
                      :label="`Delete ${item.name}`"
                      :disabled="isAdminRole(item)"
                      @click="askToDeleteRole(item)"
                  />
                </fr-tooltip>
              </template>
            </fr-data-table>
          </fr-card>

          <fr-dialog
              v-model="roleDialog"
              :title="roleForm.roleId ? 'Edit Role' : 'Add Role'"
              confirm-text="Save"
              :confirm-disabled="!roleFormValid"
              @cancel="roleDialog = false"
              @confirm="saveRole"
          >
            <fr-form ref="roleForm" v-model="roleFormValid">
              <fr-stack>
                <!-- The admin role keeps its name, so it is text under its label, with the reason -->
                <DetailValue
                    v-if="isAdminRole(roleForm)"
                    label="Name"
                    description="Every admin page needs this role, by this name"
                ><fr-text>{{ roleForm.name }}</fr-text></DetailValue>
                <fr-text-field
                    v-else
                    v-model="roleForm.name"
                    label="Name"
                    required
                    :rules="roleNameRules"
                    hint="Such as users_read"
                ></fr-text-field>
                <fr-textarea v-model="roleForm.description" label="Description" required></fr-textarea>
                <fr-select
                    v-model="roleForm.permissionIds"
                    :options="permissions"
                    option-label="name"
                    option-value="permissionId"
                    option-description="description"
                    label="Permissions"
                    multiple
                    chips
                    removable-chips
                    empty-text="This application has no permissions yet"
                    :description="roleForm.roleId
                      ? `Taking a permission off ends the sessions in ${savedDetails.applicationName} of everyone who holds this role`
                      : ''"
                ></fr-select>
              </fr-stack>
            </fr-form>
          </fr-dialog>

          <fr-card padding="none">
            <fr-data-table
                title="Permissions"
                :columns="permissionColumns"
                :items="permissions"
                item-value="permissionId"
                :loading="permissionsLoading"
                empty-text="No permissions yet"
            >
              <template #actions>
                <fr-btn aria-label="Add Permission" @click="openPermissionDialog()">Add</fr-btn>
              </template>
              <template #cell.actions="{ item }">
                <fr-tooltip text="Edit">
                  <fr-icon-btn icon="mdi-pencil" :label="`Edit ${item.name}`" @click="openPermissionDialog(item)"/>
                </fr-tooltip>
                <fr-tooltip text="Delete">
                  <fr-icon-btn icon="mdi-delete" :label="`Delete ${item.name}`" @click="askToDeletePermission(item)"/>
                </fr-tooltip>
              </template>
            </fr-data-table>
          </fr-card>
        </fr-stack>

        <fr-stack v-if="shown === 'users'">
          <fr-card>
            <fr-inline align="end">
              <fr-autocomplete
                  v-model="userToAdd"
                  :options="usersWithoutAccess"
                  option-label="username"
                  option-value="userId"
                  option-description="name"
                  label="Add a user"
                  empty-text="Everyone has access already"
                  return-object
                  class="flex-grow-1"
              />
              <fr-btn field-height :disabled="!userToAdd" @click="addChosenUser">Add</fr-btn>
            </fr-inline>
          </fr-card>

          <fr-card padding="none">
            <!-- The tab names it, so no heading; named for assistive tech -->
            <fr-data-table
                label="Users"
                :columns="userColumns"
                :items="shownApplicationUsers"
                item-value="userId"
                :loading="applicationUsersLoading"
                :search="userSearch"
                :empty-text="userSearch ? 'No user matches' : 'No one has access yet'"
            >
              <template #top>
                <fr-text-field v-model="userSearch" label="Search users" size="small" clearable/>
              </template>
              <!-- A suspended user's access is kept, and comes back when the suspension is lifted -->
              <template #cell.username="{ item }">
                <fr-inline gap="small">
                  <fr-text>{{ item.username }}</fr-text>
                  <fr-chip v-if="item.isSuspended" size="small" color="warning" label="Suspended"/>
                </fr-inline>
              </template>
              <template #cell.roles="{ item }">
                <fr-inline gap="small" wrap>
                  <fr-chip v-for="role in item.roles.slice(0, shownChips)" :key="role.roleId" size="small" :label="role.name"/>
                  <fr-tooltip v-if="item.roles.length > shownChips"
                              :text="item.roles.slice(shownChips).map(role => role.name).join(', ')">
                    <fr-chip size="small" tabindex="0" :label="`+${item.roles.length - shownChips} more`"/>
                  </fr-tooltip>
                </fr-inline>
              </template>
              <!-- Roles are changed in one place: the user's Authorization page -->
              <template #cell.actions="{ item }">
                <fr-tooltip text="Change roles">
                  <fr-icon-btn
                      icon="mdi-account-key"
                      :label="`Change roles of ${item.username}`"
                      @click="$router.push(`/admin/authorization/${item.userId}`)"
                  />
                </fr-tooltip>
                <fr-tooltip :text="removeUserBlockedReason(item) ?? 'Remove'">
                  <fr-icon-btn
                      icon="mdi-account-remove"
                      :label="`Remove ${item.username}`"
                      :disabled="!!removeUserBlockedReason(item)"
                      @click="askToRemoveUser(item)"
                  />
                </fr-tooltip>
              </template>
            </fr-data-table>
          </fr-card>
        </fr-stack>
      </template>
    </fr-tabs>

    <fr-confirmation-dialog
        v-model="removeUserDialog"
        title="Remove access"
        :message="userToRemove && `${userToRemove.username} loses access to ${savedDetails.applicationName}, and every role in it. Their sessions there end now.`"
        cancel-text="Cancel"
        confirm-text="Remove access"
        confirm-color="danger"
        @confirm="removeChosenUser"
        @cancel="userToRemove = null"
    />

    <fr-dialog
        v-model="permissionDialog"
        :title="permissionForm.permissionId ? 'Edit Permission' : 'Add Permission'"
        confirm-text="Save"
        :confirm-disabled="!permissionFormValid"
        @cancel="permissionDialog = false"
        @confirm="savePermission"
    >
      <fr-form ref="permissionForm" v-model="permissionFormValid">
        <fr-stack>
          <!-- A permission keeps its name, so once made it is text under its label -->
          <DetailValue
              v-if="permissionForm.permissionId"
              label="Name"
          ><fr-text>{{ permissionForm.name }}</fr-text></DetailValue>
          <fr-text-field
              v-else
              v-model="permissionForm.name"
              label="Name"
              required
              :rules="permissionNameRules"
              hint="An action and a resource, such as read:invoices. It can't be changed later"
          ></fr-text-field>
          <fr-textarea v-model="permissionForm.description" label="Description" required></fr-textarea>
        </fr-stack>
      </fr-form>
    </fr-dialog>

    <fr-confirmation-dialog
        v-model="deletePermissionDialog"
        title="Delete Permission"
        :message="permissionToDelete && `Delete the permission ${permissionToDelete.name}? Every role that holds it loses it, and the sessions in ${savedDetails.applicationName} of everyone who holds those roles end now. This cannot be undone.`"
        cancel-text="Cancel"
        confirm-text="Delete"
        confirm-color="danger"
        @confirm="deleteChosenPermission"
        @cancel="permissionToDelete = null"
    />

    <fr-confirmation-dialog
        v-model="deleteRoleDialog"
        title="Delete Role"
        :message="roleToDelete && `Delete the role ${roleToDelete.name}? Everyone who holds it loses it, and their sessions in ${savedDetails.applicationName} end now. This cannot be undone.`"
        cancel-text="Cancel"
        confirm-text="Delete"
        confirm-color="danger"
        @confirm="deleteChosenRole"
        @cancel="roleToDelete = null"
    />

    <fr-dialog
        v-model="dialog"
        title="Choose New Key"
        confirm-text="Save"
        :confirm-disabled="!form.newKeyId"
        @cancel="closeDialog"
        @confirm="performKeyRotation"
    >
      <fr-autocomplete
          v-model="form.newKeyId"
          :options="rotateKeysSelect"
          option-label="keyName"
          option-value="keyId"
          option-description="algorithm"
          label="Key"
      ></fr-autocomplete>
    </fr-dialog>

  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import {
  useApplicationsStore, useApplicationUsersStore, useAuthenticationStore, useKeysStore, usePermissionsStore, useRolesStore,
  useUsersStore,
} from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrForm, FrIconBtn,
  FrInline, FrPage, FrSelect, FrStack, FrTabs, FrText, FrTextField, FrTextarea, FrTooltip,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";
import { keysFreeFor } from "@/utils/keys";

export default {
  name: "ApplicationDetails",

  components: {
    DetailValue, LoadErrors, FrAutocomplete, FrBtn, FrCard, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrForm,
    FrIconBtn, FrInline, FrPage, FrSelect, FrStack, FrTabs, FrText, FrTextField, FrTextarea, FrTooltip,
  },

  data() {
    return {
      dialog: false,
      // Expired means before the page last loaded
      loadedAt: new Date(),
      // The stored application, and the copy the form edits until Save
      savedDetails: null,
      applicationDetails: null,
      currentKeyDetails: null,
      previousKeyDetails: null,
      rotateKeysSelect: [],
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      form: {
        newKeyId: '',
      },
      // How many of a row's permissions, or roles, show before "+N more"
      shownChips: 3,
      roleDialog: false,
      roleFormValid: null,
      roleForm: { roleId: null, name: '', description: '', permissionIds: [] },
      roleToDelete: null,
      deleteRoleDialog: false,
      // As the service checks it: tokens carry the name, and code compares it
      roleNameRules: [
        value => /^[a-z][a-z0-9_]*$/.test(value ?? '')
            || 'Lower case letters, digits and underscores, starting with a letter',
      ],
      roleColumns: [
        { label: 'Name', key: 'name' },
        { label: 'Description', key: 'description' },
        { label: 'Permissions', key: 'permissions', sortable: false },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
      permissionDialog: false,
      permissionFormValid: null,
      permissionForm: { permissionId: null, name: '', description: '' },
      permissionToDelete: null,
      deletePermissionDialog: false,
      // As the service checks it: an action and a resource, each as a role name is
      permissionNameRules: [
        value => /^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$/.test(value ?? '')
            || 'An action and a resource, such as read:invoices: each lower case letters, digits and underscores, starting with a letter',
      ],
      userToAdd: null,
      userToRemove: null,
      removeUserDialog: false,
      userSearch: '',
      userColumns: [
        { label: 'Username', key: 'username' },
        { label: 'Name', key: 'name' },
        { label: 'Roles', key: 'roles', sortable: false },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
      permissionColumns: [
        { label: 'Name', key: 'name' },
        { label: 'Description', key: 'description' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
    };
  },

  computed: {
    // The application's own settings, then who may do what in it, then who has it
    tabs: () => [
      { label: 'Config', value: 'config' },
      { label: 'Authorization', value: 'authorization' },
      { label: 'Users', value: 'users' },
    ],

    tab: {
      get() {
        const tab = this.$route.query.tab;
        return this.tabs.some(each => each.value === tab) ? tab : 'config';
      },
      set(tab) {
        this.$router.replace({ query: { ...this.$route.query, tab } });
      },
    },

    // With a name to show, and to search by
    shownApplicationUsers() {
      return this.applicationUsers.map(user => ({ ...user, name: `${user.firstName} ${user.lastName}` }));
    },

    usersWithoutAccess() {
      const listed = new Set(this.applicationUsers.map(user => user.userId));
      return this.users.filter(user => !listed.has(user.userId))
          .map(user => ({ ...user, name: `${user.firstName} ${user.lastName}` }));
    },

    authenticationService() {
      return this.applications.find(application => application.isAuthenticationService) ?? null;
    },

    // The current key, and the one it was rotated off, if any
    keyRows() {
      const rows = [
        { label: 'Key', keyId: this.applicationDetails.keyPairId, key: this.currentKeyDetails },
        { label: 'Previous Key', keyId: this.applicationDetails.previousKeyPairId, key: this.previousKeyDetails },
      ];
      return rows.filter(row => row.keyId);
    },

    // A redirect URI cleared is the same as none stored
    isChanged() {
      return ['applicationName', 'applicationUrl', 'redirectUri']
          .some(field => (this.applicationDetails[field] || null) !== (this.savedDetails[field] || null));
    },

    ...mapState(useApplicationsStore, [
      'applications', 'selectedApplication', 'loading', 'applicationsLoadError',
    ]),

    ...mapState(useApplicationUsersStore, {
      applicationUsers: 'applicationUsers', applicationUsersLoading: 'loading',
      applicationUsersLoadError: 'applicationUsersLoadError',
    }),

    ...mapState(useUsersStore, ['users', 'usersLoadError']),

    ...mapState(useAuthenticationStore, ['actor']),

    ...mapState(useKeysStore, [
      'availableKeys', 'keysLoadError',
    ]),

    ...mapState(useRolesStore, {
      roles: 'roles', rolesLoading: 'loading', rolesLoadError: 'rolesLoadError',
    }),

    ...mapState(usePermissionsStore, {
      permissions: 'permissions', permissionsLoading: 'loading', permissionsLoadError: 'permissionsLoadError',
    }),
  },

  methods: {
    hasExpired,

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
      'selectApplication',
      'updateApplication',
      'rotateAuthenticationKey',
    ]),

    ...mapActions(useKeysStore, [
      'fetchKeys',
    ]),

    ...mapActions(useRolesStore, [
      'fetchRolesOfApplication', 'addRole', 'updateRole', 'deleteRole',
    ]),

    ...mapActions(usePermissionsStore, [
      'fetchPermissionsOfApplication', 'addPermission', 'updatePermission', 'deletePermission',
      'setPermissionsOfRole',
    ]),

    ...mapActions(useApplicationUsersStore, ['fetchUsersOfApplication', 'addUser', 'removeUser']),

    ...mapActions(useUsersStore, ['fetchUsers']),

    // As the service refuses them: an admin's own access to this service, and
    // the access of the last admin, which would leave no one who is not
    // suspended to give the admin role back
    removeUserBlockedReason(user) {
      if (!this.savedDetails?.isAuthenticationService) {
        return null;
      }
      if (user.userId === this.actor?.userId) {
        return "You can't remove your own access to this service";
      }
      const isAdmin = each => each.roles.some(role => role.name === 'admin');
      const otherAdmins = this.applicationUsers.filter(each => each.userId !== user.userId && !each.isSuspended && isAdmin(each));
      return isAdmin(user) && otherAdmins.length === 0 ? "The last admin can't lose access to this service" : null;
    },

    async addChosenUser() {
      if (await this.addUser(this.userToAdd, this.savedDetails, this.authenticationService)) {
        this.userToAdd = null;
      }
    },

    askToRemoveUser(user) {
      this.userToRemove = user;
      this.removeUserDialog = true;
    },

    async removeChosenUser() {
      const user = this.userToRemove;
      this.userToRemove = null;
      await this.removeUser(user, this.savedDetails);
    },

    // This service's own admin role, which every admin page needs
    isAdminRole(role) {
      return !!this.savedDetails?.isAuthenticationService && !!role.roleId
          && this.roles.some(each => each.roleId === role.roleId && each.name === 'admin');
    },

    async openRoleDialog(role) {
      this.roleForm = role
          ? {
            roleId: role.roleId,
            name: role.name,
            description: role.description,
            permissionIds: role.permissions.map(permission => permission.permissionId),
          }
          : { roleId: null, name: '', description: '', permissionIds: [] };
      this.roleDialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.roleForm.resetValidation();
    },

    // A failed save keeps the dialog open, to correct. Once the role is
    // saved the dialog closes, even if a permission was refused: saving
    // again would add the role twice. The reload shows what it holds
    async saveRole() {
      if (!(await this.$refs.roleForm.validate())) {
        return;
      }
      const { roleId, permissionIds } = this.roleForm;
      const saved = roleId
          ? (await this.updateRole(this.roleForm)) && this.roleForm
          : await this.addRole(this.savedDetails.applicationId, this.roleForm);
      if (saved) {
        this.roleDialog = false;
        const held = this.roles.find(role => role.roleId === roleId)?.permissions ?? [];
        await this.setPermissionsOfRole(saved, held, permissionIds);
        await this.fetchRolesOfApplication(this.savedDetails.applicationId);
      }
    },

    async openPermissionDialog(permission) {
      this.permissionForm = permission
          ? { permissionId: permission.permissionId, name: permission.name, description: permission.description }
          : { permissionId: null, name: '', description: '' };
      this.permissionDialog = true;
      await this.$nextTick();
      this.$refs.permissionForm.resetValidation();
    },

    // A failed save keeps the dialog open, to correct
    async savePermission() {
      if (!(await this.$refs.permissionForm.validate())) {
        return;
      }
      const saved = this.permissionForm.permissionId
          ? await this.updatePermission(this.permissionForm)
          : await this.addPermission(this.savedDetails.applicationId, this.permissionForm);
      if (saved) {
        this.permissionDialog = false;
        await this.fetchPermissionsOfApplication(this.savedDetails.applicationId);
      }
    },

    askToDeletePermission(permission) {
      this.permissionToDelete = permission;
      this.deletePermissionDialog = true;
    },

    // Deleting a permission takes it off every role, so both lists reload
    async deleteChosenPermission() {
      const permission = this.permissionToDelete;
      this.permissionToDelete = null;
      if (await this.deletePermission(permission)) {
        await this.fetchPermissionsOfApplication(this.savedDetails.applicationId);
        await this.fetchRolesOfApplication(this.savedDetails.applicationId);
      }
    },

    askToDeleteRole(role) {
      this.roleToDelete = role;
      this.deleteRoleDialog = true;
    },

    async deleteChosenRole() {
      const role = this.roleToDelete;
      this.roleToDelete = null;
      if (await this.deleteRole(role)) {
        await this.fetchRolesOfApplication(this.savedDetails.applicationId);
      }
    },

    resetForm() {
      this.form = {
        newKeyId: '',
      };
    },

    openDialog() {
      this.dialog = true;
      this.resetForm();
    },

    closeDialog() {
      this.dialog = false;
      this.resetForm();
    },

    async refreshData() {
      this.loadedAt = new Date();
      await this.fetchKeys();
      await this.fetchApplications();
      await this.selectApplication(this.$route.params.id);
      this.savedDetails = this.selectedApplication.applicationDetails;
      // An unknown id has nothing to copy, so the page stays hidden
      this.applicationDetails = this.savedDetails && { ...this.savedDetails };
      if (!this.savedDetails) {
        return;
      }
      await this.fetchRolesOfApplication(this.savedDetails.applicationId);
      await this.fetchPermissionsOfApplication(this.savedDetails.applicationId);
      await this.fetchUsersOfApplication(this.savedDetails.applicationId);
      await this.fetchUsers();

      this.currentKeyDetails = this.availableKeys.find(key => key.keyId === this.applicationDetails.keyPairId);
      this.previousKeyDetails = this.availableKeys.find(key => key.keyId === this.applicationDetails.previousKeyPairId);
      this.rotateKeysSelect = keysFreeFor(this.availableKeys, this.applications, this.applicationDetails.applicationId)
        .filter(key => key.keyId !== this.applicationDetails.keyPairId);

      console.log('refreshData', {
        currentKey: this.currentKeyDetails,
        prevKey: this.previousKeyDetails,
        app: this.applicationDetails,
      });
    },

    // A failed save keeps the change, to correct or Reset
    async updateApplicationDetails() {
      if (await this.updateApplication(this.applicationDetails)) {
        await this.refreshData();
      }
    },

    async performKeyRotation() {
      console.log('performKeyRotation');
      await this.rotateAuthenticationKey(this.applicationDetails.applicationId, this.form.newKeyId);
      this.closeDialog();
      await this.refreshData();
    },
  },

  mounted() {
    this.refreshData();
  },
}
</script>

<style scoped>

</style>