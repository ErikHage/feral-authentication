<template>
  <fr-page v-if="applicationDetails" title="Application Details">
    <LoadErrors :messages="[
      applicationsLoadError, keysLoadError, rolesLoadError, permissionsLoadError, applicationUsersLoadError, usersLoadError,
      secretsLoadError, savedDetails.isAuthenticationService ? clientsLoadError : null,
    ]"/>
    <!-- Above the tabs, so it shows on each. Part of the page as it loads, so not read out -->
    <fr-alert
        v-if="currentKeyWarning"
        :color="currentKeyWarning.color"
        :title="currentKeyWarning.title"
        :text="currentKeyWarning.text"
        :live="false"
    />
    <!-- The tab is kept in the url, so a reload or a link opens the same one -->
    <fr-tabs v-model="tab" :options="tabs" label="Application">
      <template #default="{ tab: shown }">
        <fr-stack v-if="shown === 'config'">
          <fr-card>
            <fr-form v-model="formValid">
              <fr-stack>
                <!-- An application keeps its id: it is text under its label, not a field. Apps configure it, so it can be copied -->
                <DetailValue label="Application Id"><fr-copy-field :text="applicationDetails.applicationId"/></DetailValue>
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
              </fr-stack>
            </fr-form>
            <template #actions>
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

          <ClientSecretsCard :application="savedDetails"/>
        </fr-stack>

        <fr-card v-if="shown === 'keys'" padding="none">
          <!-- The tab names it, so no heading; named for assistive tech -->
          <fr-data-table
              label="Keys"
              :columns="keyColumns"
              :items="applicationKeys"
              item-value="keyId"
              :loading="keysLoading"
              empty-text="No keys yet"
          >
            <template #actions>
              <fr-btn @click="openGenerateDialog">Generate</fr-btn>
            </template>
            <template #cell.keyName="{ item }">
              <fr-btn variant="text" :to="`/admin/keys/${item.keyId}`">{{ item.keyName }}</fr-btn>
            </template>
            <!-- Shown in local time; sorted by the service's value, which sorts as time does -->
            <template #cell.expiration="{ item }">
              <fr-inline gap="small">
                <span>{{ formatDateTime(item.expiration) }}</span>
                <fr-chip v-if="hasExpired(item.expiration, loadedAt)" color="danger" size="small" label="Expired"/>
                <fr-chip v-else-if="item.status === 'Current' && expiryWarningOf(item, loadedAt)"
                         color="warning" size="small" label="Expires soon"/>
              </fr-inline>
            </template>
            <!-- The current key signs, so it can be neither made current nor deleted. An expired key can't sign -->
            <template #cell.actions="{ item }">
              <template v-if="item.status !== 'Current'">
                <fr-tooltip :text="hasExpired(item.expiration, loadedAt) ? 'Expired: it can\'t sign' : 'Make current'">
                  <fr-icon-btn
                      icon="mdi-key-arrow-right"
                      :label="`Make ${item.keyName} current`"
                      :disabled="hasExpired(item.expiration, loadedAt)"
                      @click="askToMakeCurrent(item)"
                  />
                </fr-tooltip>
                <fr-tooltip :text="item.status === 'Previous' ? previousKeyHoldMessage : 'Delete'">
                  <fr-icon-btn
                      icon="mdi-delete"
                      :label="`Delete ${item.keyName}`"
                      :disabled="item.status === 'Previous'"
                      @click="askToDeleteKey(item)"
                  />
                </fr-tooltip>
              </template>
            </template>
          </fr-data-table>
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

        <ApplicationClients v-if="shown === 'clients'" :application="savedDetails"/>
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
        v-model="generateDialog"
        title="Generate Key"
        confirm-text="Generate"
        :confirm-disabled="!keyFormValid"
        @cancel="generateDialog = false"
        @confirm="generate"
    >
      <fr-form ref="keyForm" v-model="keyFormValid">
        <fr-stack>
          <fr-text-field v-model="keyForm.keyName" label="Key Name" required></fr-text-field>
          <fr-segmented-control v-model="keyForm.algorithm" :options="algorithms" label="Algorithm"></fr-segmented-control>
          <fr-text-field
              v-model="keyForm.expiration"
              label="Expiration Date"
              required
              :rules="[futureExpirationRule]"
              type="datetime-local"
          ></fr-text-field>
        </fr-stack>
      </fr-form>
    </fr-dialog>

    <fr-confirmation-dialog
        v-model="makeCurrentDialog"
        title="Make Current"
        :message="keyToMakeCurrent && makeCurrentMessage(keyToMakeCurrent)"
        cancel-text="Cancel"
        confirm-text="Make current"
        @confirm="makeChosenKeyCurrent"
        @cancel="keyToMakeCurrent = null"
    />

    <fr-confirmation-dialog
        v-model="deleteKeyDialog"
        title="Delete Key"
        :message="keyToDelete && `Delete the key ${keyToDelete.keyName}? This cannot be undone.`"
        cancel-text="Cancel"
        confirm-text="Delete"
        confirm-color="danger"
        @confirm="deleteChosenKey"
        @cancel="keyToDelete = null"
    />

  </fr-page>
</template>

<script>
import { mapActions, mapState } from "pinia";

import {
  useApplicationsStore, useApplicationUsersStore, useAuthenticationStore, useClientSecretsStore, useClientsStore,
  useKeysStore, usePermissionsStore, useRolesStore, useUsersStore,
} from "@/store";
import {
  FrAlert, FrAutocomplete, FrBtn, FrCard, FrChip, FrConfirmationDialog, FrCopyField, FrDataTable, FrDialog, FrForm,
  FrIconBtn, FrInline, FrPage, FrSegmentedControl, FrSelect, FrStack, FrTabs, FrText, FrTextField, FrTextarea, FrTooltip,
  formatDateTime, formatDuration,
} from "@feral-auth/vue-components";
import ApplicationClients from "@/components/ApplicationClients.vue";
import ClientSecretsCard from "@/components/ClientSecretsCard.vue";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";
import {
  defaultAlgorithm, defaultKeyExpiration, expiryWarningOf, futureExpirationRule, keyStatus, nextKeyName,
  previousKeyVerifiesUntil,
} from "@/utils/keys";

export default {
  name: "ApplicationDetails",

  components: {
    ApplicationClients, ClientSecretsCard, DetailValue, LoadErrors, FrAlert, FrAutocomplete, FrBtn, FrCard, FrChip,
    FrConfirmationDialog, FrCopyField, FrDataTable, FrDialog, FrForm, FrIconBtn, FrInline, FrPage, FrSegmentedControl, FrSelect,
    FrStack, FrTabs, FrText, FrTextField, FrTextarea, FrTooltip,
  },

  data() {
    return {
      // Expired means before the page last loaded
      loadedAt: new Date(),
      // The stored application, and the copy the form edits until Save
      savedDetails: null,
      applicationDetails: null,
      // Vuetify's: null until every field has been checked, then true or false
      formValid: null,
      generateDialog: false,
      keyFormValid: null,
      keyForm: { keyName: '', algorithm: defaultAlgorithm, expiration: '' },
      algorithms: ['EdDSA', 'RS256'],
      keyToMakeCurrent: null,
      makeCurrentDialog: false,
      keyToDelete: null,
      deleteKeyDialog: false,
      keyColumns: [
        { label: 'Name', key: 'keyName' },
        { label: 'Algorithm', key: 'algorithm' },
        { label: 'Expiration', key: 'expiration' },
        { label: 'Status', key: 'status' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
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
    // The application's own settings and keys, then who may do what in it, then who has it, and, for
    // this service's own, which applications may call it as themselves: no other can have clients
    tabs() {
      return [
        { label: 'Config', value: 'config' },
        { label: 'Keys', value: 'keys' },
        { label: 'Authorization', value: 'authorization' },
        { label: 'Users', value: 'users' },
        ...(this.savedDetails?.isAuthenticationService ? [{ label: 'Clients', value: 'clients' }] : []),
      ];
    },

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

    // Its own keys, each with its part in signing; an empty status sorts and shows as nothing
    applicationKeys() {
      return this.availableKeys
          .filter(key => key.applicationId === this.savedDetails.applicationId)
          .map(key => ({ ...key, status: keyStatus(key, this.savedDetails, this.loadedAt) ?? '' }));
    },

    // Why the previous key can't be deleted yet. After its hour it shows as unused, and can be
    previousKeyHoldMessage() {
      const until = previousKeyVerifiesUntil(this.savedDetails);
      return `Verifies tokens signed before the rotation until ${until && formatDateTime(until)}`;
    },

    // The key the application signs with: whether it has expired, or soon will. Logins to the application fail
    // once it has, so this says what to do
    currentKeyWarning() {
      const key = this.applicationKeys.find(each => each.status === 'Current');
      const warning = key && expiryWarningOf(key, this.loadedAt);
      if (!warning) {
        return null;
      }
      const { applicationName } = this.savedDetails;
      const expiration = formatDateTime(key.expiration);
      if (warning === 'expired') {
        return {
          color: 'danger',
          title: 'The current key has expired',
          text: `${key.keyName} expired on ${expiration}. Logins to ${applicationName} fail until a key that hasn't `
              + 'expired is made current.',
        };
      }
      const left = formatDuration(new Date(key.expiration).getTime() - this.loadedAt.getTime());
      return {
        color: 'warning',
        title: 'The current key expires soon',
        text: `${key.keyName} expires on ${expiration}, in ${left}. Generate a key and make it current before then.`,
      };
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

    ...mapState(useClientSecretsStore, ['secretsLoadError']),

    ...mapState(useClientsStore, ['clientsLoadError']),

    ...mapState(useAuthenticationStore, ['actor']),

    ...mapState(useKeysStore, {
      availableKeys: 'availableKeys', keysLoading: 'loading', keysLoadError: 'keysLoadError',
    }),

    ...mapState(useRolesStore, {
      roles: 'roles', rolesLoading: 'loading', rolesLoadError: 'rolesLoadError',
    }),

    ...mapState(usePermissionsStore, {
      permissions: 'permissions', permissionsLoading: 'loading', permissionsLoadError: 'permissionsLoadError',
    }),
  },

  methods: {
    hasExpired,
    expiryWarningOf,
    futureExpirationRule,
    formatDateTime,

    ...mapActions(useApplicationsStore, [
      'fetchApplications',
      'selectApplication',
      'updateApplication',
      'rotateAuthenticationKey',
    ]),

    ...mapActions(useKeysStore, [
      'fetchKeys', 'generateKey', 'deleteKey',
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

    ...mapActions(useClientSecretsStore, ['fetchSecretsOfApplication']),

    ...mapActions(useClientsStore, ['fetchClientsOfApplication']),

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

    async openGenerateDialog() {
      this.keyForm = {
        keyName: nextKeyName(this.savedDetails.applicationName, this.applicationKeys),
        algorithm: defaultAlgorithm,
        expiration: defaultKeyExpiration(new Date()),
      };
      this.generateDialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.keyForm.resetValidation();
    },

    // A failed generate keeps the dialog open, to correct
    async generate() {
      if (!(await this.$refs.keyForm.validate())) {
        return;
      }
      if (await this.generateKey(this.savedDetails.applicationId, this.keyForm)) {
        this.generateDialog = false;
        this.loadedAt = new Date();
        await this.fetchKeys();
      }
    },

    // What changes: the current key is kept to verify, and the previous one, if any, is dropped
    makeCurrentMessage(key) {
      const { applicationName } = this.savedDetails;
      const current = this.applicationKeys.find(each => each.status === 'Current');
      const previous = this.applicationKeys.find(each => each.status === 'Previous' && each.keyId !== key.keyId);
      const kept = current ? ` Tokens signed with ${current.keyName} keep verifying for an hour.` : '';
      // Only while it is within its hour: after that, nothing it signed still verifies
      const dropped = previous ? ` Tokens signed with ${previous.keyName} stop verifying now.` : '';
      return `Sign ${applicationName}'s tokens with ${key.keyName} from now on?${kept}${dropped}`;
    },

    askToMakeCurrent(key) {
      this.keyToMakeCurrent = key;
      this.makeCurrentDialog = true;
    },

    async makeChosenKeyCurrent() {
      const key = this.keyToMakeCurrent;
      this.keyToMakeCurrent = null;
      await this.rotateAuthenticationKey(this.savedDetails.applicationId, key);
      await this.refreshData();
    },

    askToDeleteKey(key) {
      this.keyToDelete = key;
      this.deleteKeyDialog = true;
    },

    async deleteChosenKey() {
      const key = this.keyToDelete;
      this.keyToDelete = null;
      if (await this.deleteKey(key)) {
        await this.fetchKeys();
      }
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
      await this.fetchSecretsOfApplication(this.savedDetails.applicationId);
      if (this.savedDetails.isAuthenticationService) {
        await this.fetchClientsOfApplication(this.savedDetails.applicationId);
      }
    },

    // A failed save keeps the change, to correct or Reset
    async updateApplicationDetails() {
      if (await this.updateApplication(this.applicationDetails)) {
        await this.refreshData();
      }
    },
  },

  mounted() {
    this.refreshData();
  },
}
</script>

<style scoped>

</style>