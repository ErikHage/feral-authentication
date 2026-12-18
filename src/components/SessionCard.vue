<template>
  <fr-card
      role="region"
      :aria-label="`Session ${session.sessionId}`"
      :title="session.sessionId"
      :subtitle="current ? 'current session' : 'remote session'"
  >
    <template #title-end>
      <fr-icon v-if="current" color="primary" icon="mdi-star"/>
    </template>
    <fr-stack>
      <fr-text-field :model-value="applicationName" label="Application" readonly/>
      <fr-text-field :model-value="session.roles" label="Authorization" readonly/>
      <!-- A sign-in lasts days and renews its session; the session's 15 minutes would mislead -->
      <template v-if="session.signIn">
        <fr-text-field :model-value="device" label="Device" readonly/>
        <fr-text-field :model-value="localTime(session.signIn.startedAt)" label="Signed in" readonly/>
        <fr-text-field :model-value="localTime(session.signIn.idleExpiresAt)" label="Ends if unused" readonly/>
        <fr-text-field :model-value="localTime(session.signIn.expiresAt)" label="Ends" readonly/>
      </template>
      <fr-text-field v-else :model-value="localTime(session.expiration)" label="Expiration" readonly/>
    </fr-stack>
    <template #actions>
      <fr-btn color="danger" :disabled="current" @click="$emit('end', session.sessionId)">{{ endLabel }}</fr-btn>
    </template>
  </fr-card>
</template>

<script>
import { FrBtn, FrCard, FrIcon, FrStack, FrTextField } from "@feral-auth/vue-components";
import { deviceLabel } from "@/utils/devices";
import { localTime } from "@/utils/dates";

/**
 * One session, as the user's own sessions page and an admin's page of a
 * user's sessions show it. A session a client keeps renewing shows the
 * sign-in it renews. The current session can't be ended from here: that is
 * logging out.
 */
export default {
  name: 'SessionCard',

  components: { FrBtn, FrCard, FrIcon, FrStack, FrTextField },

  props: {
    session: { type: Object, required: true },
    applicationName: { type: String, required: true },
    current: { type: Boolean, required: true },
    // What ending it is called on the page: Revoke, End
    endLabel: { type: String, required: true },
  },

  emits: ['end'],

  methods: {
    localTime,
  },

  computed: {
    device() {
      return deviceLabel(this.session.signIn.device);
    },
  },
}
</script>
