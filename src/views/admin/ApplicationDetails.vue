<template>
  <fr-page v-if="applicationDetails" title="Application Details">
    <LoadErrors :messages="[applicationsLoadError, keysLoadError, rolesLoadError]"/>
    <fr-card>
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

    <fr-card padding="none">
      <fr-data-table
          title="Roles"
          :columns="roleColumns"
          :items="roles"
          item-value="roleId"
          :loading="rolesLoading"
      >
        <template #actions>
          <fr-btn @click="openRoleDialog()">Add</fr-btn>
        </template>
        <template #cell.actions="{ item }">
          <fr-icon-btn icon="mdi-pencil" :label="`Edit ${item.name}`" @click="openRoleDialog(item)"/>
          <fr-tooltip :text="isAdminRole(item) ? 'Every admin page needs this role' : ''">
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
        </fr-stack>
      </fr-form>
    </fr-dialog>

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

import { useApplicationsStore, useKeysStore, useRolesStore } from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrForm, FrIconBtn,
  FrInline, FrPage, FrStack, FrText, FrTextField, FrTextarea, FrTooltip,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import LoadErrors from "@/components/LoadErrors.vue";
import { hasExpired } from "@/utils/dates";

export default {
  name: "ApplicationDetails",

  components: {
    DetailValue, LoadErrors, FrAutocomplete, FrBtn, FrCard, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrForm,
    FrIconBtn, FrInline, FrPage, FrStack, FrText, FrTextField, FrTextarea, FrTooltip,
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
      roleDialog: false,
      roleFormValid: null,
      roleForm: { roleId: null, name: '', description: '' },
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
        { label: 'Actions', key: 'actions', sortable: false },
      ],
    };
  },

  computed: {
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
      'selectedApplication', 'loading', 'applicationsLoadError',
    ]),

    ...mapState(useKeysStore, [
      'availableKeys', 'keysLoadError',
    ]),

    ...mapState(useRolesStore, {
      roles: 'roles', rolesLoading: 'loading', rolesLoadError: 'rolesLoadError',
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

    // This service's own admin role, which every admin page needs
    isAdminRole(role) {
      return !!this.savedDetails?.isAuthenticationService && !!role.roleId
          && this.roles.some(each => each.roleId === role.roleId && each.name === 'admin');
    },

    async openRoleDialog(role) {
      this.roleForm = role
          ? { roleId: role.roleId, name: role.name, description: role.description }
          : { roleId: null, name: '', description: '' };
      this.roleDialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.roleForm.resetValidation();
    },

    // A failed save keeps the dialog open, to correct
    async saveRole() {
      if (!(await this.$refs.roleForm.validate())) {
        return;
      }
      const saved = this.roleForm.roleId
          ? await this.updateRole(this.roleForm)
          : await this.addRole(this.savedDetails.applicationId, this.roleForm);
      if (saved) {
        this.roleDialog = false;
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

      this.currentKeyDetails = this.availableKeys.find(key => key.keyId === this.applicationDetails.keyPairId);
      this.previousKeyDetails = this.availableKeys.find(key => key.keyId === this.applicationDetails.previousKeyPairId);
      this.rotateKeysSelect = this.availableKeys.filter(key => key.keyId !== this.applicationDetails.keyPairId);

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