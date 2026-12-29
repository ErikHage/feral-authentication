<template>
  <fr-card padding="none">
    <fr-data-table
        title="Client secrets"
        :columns="columns"
        :items="secretsOfApplication"
        item-value="secretId"
        :loading="loading"
        empty-text="No client secrets. An application needs one only to call this service as itself, with no user"
    >
      <template #actions>
        <fr-btn aria-label="Add Client Secret" @click="openAddDialog">Add</fr-btn>
      </template>
      <!-- Shown in local time; sorted by the service's value, which sorts as time does -->
      <template #cell.createdAt="{ item }">{{ formatDateTime(item.createdAt) }}</template>
      <template #cell.lastUsedAt="{ item }">{{ item.lastUsedAt ? formatDateTime(item.lastUsedAt) : 'Never' }}</template>
      <template #cell.actions="{ item }">
        <fr-tooltip text="Delete">
          <fr-icon-btn icon="mdi-delete" :label="`Delete ${item.name}`" @click="askToDelete(item)"/>
        </fr-tooltip>
      </template>
    </fr-data-table>

    <fr-dialog
        v-model="addDialog"
        title="Add Client Secret"
        confirm-text="Add"
        :confirm-disabled="!formValid"
        :confirm-loading="adding"
        @cancel="addDialog = false"
        @confirm="add"
    >
      <fr-form ref="form" v-model="formValid">
        <fr-text-field
            v-model="name"
            label="Name"
            required
            :rules="nameRules"
            hint="To tell it from the application's others, such as production"
        />
      </fr-form>
    </fr-dialog>

    <!-- It can't be shown again, so a stray click or Escape doesn't close it -->
    <fr-dialog
        :model-value="!!added"
        title="New Client Secret"
        persistent
        hide-cancel
        confirm-text="Done"
        @confirm="added = null"
    >
      <fr-stack v-if="added">
        <fr-text>Copy {{ added.name }} now, and keep it where {{ application.applicationName }} reads its secrets.
          It won't be shown again.</fr-text>
        <DetailValue label="Secret"><fr-copy-field :text="added.secret" show-button="always"/></DetailValue>
      </fr-stack>
    </fr-dialog>

    <fr-confirmation-dialog
        v-model="deleteDialog"
        title="Delete Client Secret"
        :message="secretToDelete && `Delete the client secret ${secretToDelete.name}? ${application.applicationName} can get no new tokens with it from now on. A token it already has lasts up to 15 minutes. This cannot be undone.`"
        cancel-text="Cancel"
        confirm-text="Delete"
        confirm-color="danger"
        @confirm="deleteChosen"
        @cancel="secretToDelete = null"
    />
  </fr-card>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useClientSecretsStore } from "@/store";
import {
  FrBtn, FrCard, FrConfirmationDialog, FrCopyField, FrDataTable, FrDialog, FrForm, FrIconBtn, FrStack, FrText,
  FrTextField, FrTooltip, formatDateTime,
} from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";

/**
 * An application's client secrets, which it proves itself with when it calls
 * this service as itself. A new one is shown once: it is held only
 * here, never in the store, and goes when its dialog closes. The page loads
 * the list
 */
export default {
  name: "ClientSecretsCard",

  components: {
    DetailValue, FrBtn, FrCard, FrConfirmationDialog, FrCopyField, FrDataTable, FrDialog, FrForm, FrIconBtn, FrStack,
    FrText, FrTextField, FrTooltip,
  },

  // As stored, not as edited
  props: { application: { type: Object, required: true } },

  data() {
    return {
      columns: [
        { label: 'Name', key: 'name' },
        { label: 'Created', key: 'createdAt' },
        { label: 'Last used', key: 'lastUsedAt' },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
      addDialog: false,
      adding: false,
      formValid: null,
      name: '',
      // As the service checks it
      nameRules: [value => (value ?? '').length <= 255 || 'At most 255 characters'],
      // The one just made, with its secret, while its dialog is open
      added: null,
      secretToDelete: null,
      deleteDialog: false,
    };
  },

  computed: {
    ...mapState(useClientSecretsStore, ['secrets', 'loading']),

    // Not those of the application shown before, while this one's load
    secretsOfApplication() {
      return this.secrets.filter(secret => secret.applicationId === this.application.applicationId);
    },
  },

  methods: {
    formatDateTime,

    ...mapActions(useClientSecretsStore, ['fetchSecretsOfApplication', 'addSecret', 'deleteSecret']),

    async openAddDialog() {
      this.name = '';
      this.addDialog = true;
      // The dialog keeps its form between openings, so clear the last one's errors
      await this.$nextTick();
      this.$refs.form.resetValidation();
    },

    // A failed add keeps the dialog open, to correct
    async add() {
      if (this.adding || !(await this.$refs.form.validate())) {
        return;
      }
      this.adding = true;
      const added = await this.addSecret(this.application.applicationId, this.name);
      this.adding = false;
      if (added) {
        this.addDialog = false;
        this.added = added;
        await this.fetchSecretsOfApplication(this.application.applicationId);
      }
    },

    askToDelete(secret) {
      this.secretToDelete = secret;
      this.deleteDialog = true;
    },

    async deleteChosen() {
      const secret = this.secretToDelete;
      this.secretToDelete = null;
      if (await this.deleteSecret(secret)) {
        await this.fetchSecretsOfApplication(this.application.applicationId);
      }
    },
  },
}
</script>
