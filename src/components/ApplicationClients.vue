<template>
  <fr-stack>
    <fr-card>
      <fr-inline align="end">
        <fr-autocomplete
            v-model="clientToAdd"
            :options="applicationsToAdd"
            option-label="applicationName"
            option-value="applicationId"
            label="Add a client"
            empty-text="Every other application is a client already"
            return-object
            class="flex-grow-1"
        />
        <fr-btn field-height :disabled="!clientToAdd" @click="addChosen">Add</fr-btn>
      </fr-inline>
    </fr-card>

    <fr-card padding="none">
      <!-- The tab names it, so no heading; named for assistive tech -->
      <fr-data-table
          label="Clients"
          :columns="columns"
          :items="clients"
          item-value="clientId"
          :loading="clientsLoading"
          :empty-text="`No application can call ${application.applicationName} as itself yet`"
      >
        <template #cell.roles="{ item }">
          <fr-inline gap="small" wrap>
            <fr-chip v-for="role in item.roles" :key="role.roleId" size="small" :label="role.name"/>
          </fr-inline>
        </template>
        <template #cell.actions="{ item }">
          <fr-tooltip text="Change roles">
            <fr-icon-btn
                icon="mdi-account-key"
                :label="`Change roles of ${item.clientName}`"
                @click="openRolesDialog(item)"
            />
          </fr-tooltip>
          <fr-tooltip text="Remove">
            <fr-icon-btn icon="mdi-delete" :label="`Remove ${item.clientName}`" @click="askToRemove(item)"/>
          </fr-tooltip>
        </template>
      </fr-data-table>
    </fr-card>

    <fr-dialog
        v-model="rolesDialog"
        :title="`Roles of ${clientToChange?.clientName}`"
        confirm-text="Save"
        :confirm-loading="saving"
        @cancel="rolesDialog = false"
        @confirm="saveRoles"
    >
      <fr-stack gap="small">
        <fr-checkbox
            v-for="role in rolesToGive"
            :key="role.roleId"
            v-model="roleIds"
            :value="role.roleId"
            :label="role.name"
            :description="role.description"
        />
        <fr-text v-if="rolesToGive.length === 0" muted>
          {{ application.applicationName }} has no role a client can have. Add one on the Authorization tab.
        </fr-text>
      </fr-stack>
    </fr-dialog>

    <fr-confirmation-dialog
        v-model="removeDialog"
        title="Remove client"
        :message="clientToRemove && `${clientToRemove.clientName} can no longer call ${application.applicationName} as itself, and loses every role in it. Its tokens stop working now.`"
        cancel-text="Cancel"
        confirm-text="Remove client"
        confirm-color="danger"
        @confirm="removeChosen"
        @cancel="clientToRemove = null"
    />
  </fr-stack>
</template>

<script>
import { mapActions, mapState } from "pinia";

import { useApplicationsStore, useClientsStore, useRolesStore } from "@/store";
import {
  FrAutocomplete, FrBtn, FrCard, FrCheckbox, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrIconBtn, FrInline,
  FrStack, FrText, FrTooltip,
} from "@feral-auth/vue-components";

// The service gives it to no client: no admin endpoint takes one
const ADMIN_ROLE = 'admin';

/**
 * The applications that may call `application`, this service's own, as
 * themselves, with no user, and their roles in it. The page loads the
 * clients, the applications and the roles
 */
export default {
  name: "ApplicationClients",

  components: {
    FrAutocomplete, FrBtn, FrCard, FrCheckbox, FrChip, FrConfirmationDialog, FrDataTable, FrDialog, FrIconBtn, FrInline,
    FrStack, FrText, FrTooltip,
  },

  props: { application: { type: Object, required: true } },

  data() {
    return {
      columns: [
        { label: 'Name', key: 'clientName' },
        { label: 'Roles', key: 'roles', sortable: false },
        { label: 'Actions', key: 'actions', sortable: false },
      ],
      clientToAdd: null,
      clientToChange: null,
      rolesDialog: false,
      roleIds: [],
      saving: false,
      clientToRemove: null,
      removeDialog: false,
    };
  },

  computed: {
    ...mapState(useApplicationsStore, ['applications']),
    ...mapState(useRolesStore, ['roles']),
    ...mapState(useClientsStore, { clients: 'clients', clientsLoading: 'loading' }),

    // Not itself, which has no need to call itself
    applicationsToAdd() {
      const listed = new Set(this.clients.map(client => client.clientId));
      return this.applications.filter(({ applicationId }) =>
          applicationId !== this.application.applicationId && !listed.has(applicationId));
    },

    rolesToGive() {
      return this.roles.filter(role => role.name !== ADMIN_ROLE);
    },
  },

  methods: {
    ...mapActions(useClientsStore, ['addClient', 'removeClient', 'setRolesOfClient']),

    // A failed add keeps the choice, to try again
    async addChosen() {
      const { applicationId, applicationName } = this.clientToAdd;
      if (await this.addClient(this.application.applicationId, { clientId: applicationId, clientName: applicationName })) {
        this.clientToAdd = null;
      }
    },

    openRolesDialog(client) {
      this.clientToChange = client;
      this.roleIds = client.roles.map(role => role.roleId);
      this.rolesDialog = true;
    },

    // A failed save keeps the dialog open, to try again
    async saveRoles() {
      if (this.saving) {
        return;
      }
      this.saving = true;
      const saved = await this.setRolesOfClient(this.application.applicationId, this.clientToChange, this.roleIds);
      this.saving = false;
      if (saved) {
        this.rolesDialog = false;
      }
    },

    askToRemove(client) {
      this.clientToRemove = client;
      this.removeDialog = true;
    },

    async removeChosen() {
      const client = this.clientToRemove;
      this.clientToRemove = null;
      await this.removeClient(this.application.applicationId, client);
    },
  },
}
</script>
