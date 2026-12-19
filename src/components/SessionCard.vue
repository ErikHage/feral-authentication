<template>
  <fr-card
      role="region"
      :aria-label="`Session ${session.sessionId}`"
      :data-session-id="session.sessionId"
      :title="applicationName"
      :subtitle="device"
  >
    <template #title-end>
      <fr-chip v-if="current" color="primary" size="small" label="This session"/>
    </template>
    <!-- Nothing here can be changed, so each value is text under its label, not a field.
         Each is a group named by its label, which ARIA allows where a plain element can't be named -->
    <fr-grid :min-item-width="160">
      <fr-field-group size="small" label="Authorization" :label-id="idOf('authorization')">
        <div role="group" :aria-labelledby="idOf('authorization')">
          <fr-inline v-if="roles.length > 0" gap="small" wrap>
            <fr-chip v-for="role in roles" :key="role" size="small" :label="role"/>
          </fr-inline>
          <fr-text v-else muted>No roles</fr-text>
        </div>
      </fr-field-group>
      <fr-field-group v-for="time in times" :key="time.key" size="small" :label="time.label" :label-id="idOf(time.key)">
        <div role="group" :aria-labelledby="idOf(time.key)">
          <fr-text>{{ localTime(time.value) }}</fr-text>
        </div>
      </fr-field-group>
    </fr-grid>
    <template #actions>
      <fr-btn color="danger" :disabled="current" @click="$emit('end', session.sessionId)">{{ endLabel }}</fr-btn>
    </template>
  </fr-card>
</template>

<script>
import { FrBtn, FrCard, FrChip, FrFieldGroup, FrGrid, FrInline, FrText } from "@feral-auth/vue-components";
import { deviceLabel } from "@/utils/devices";
import { localTime } from "@/utils/dates";

/**
 * One session, as the user's own sessions page and an admin's page of a
 * user's sessions show it: titled by its application, under the device it
 * was signed in on. A session a client keeps renewing shows the sign-in it
 * renews. The current session can't be ended from here: that is logging
 * out. The session's id is left off the screen, but names the card for
 * assistive technology and is in its data-session-id, for debugging.
 */
export default {
  name: 'SessionCard',

  components: { FrBtn, FrCard, FrChip, FrFieldGroup, FrGrid, FrInline, FrText },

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

    // Ids unique to this card, as two cards can be on one page
    idOf(field) {
      return `session-${this.session.sessionId}-${field}`;
    },
  },

  computed: {
    // A session with no sign-in was never tied to a device, so it names none
    device() {
      return this.session.signIn ? deviceLabel(this.session.signIn.device) : undefined;
    },

    roles() {
      return this.session.roles ?? [];
    },

    // A sign-in lasts days and renews its session; the session's 15 minutes would mislead
    times() {
      const { signIn } = this.session;
      if (!signIn) {
        return [{ key: 'expiration', label: 'Expiration', value: this.session.expiration }];
      }
      return [
        { key: 'signed-in', label: 'Signed in', value: signIn.startedAt },
        { key: 'idle-ends', label: 'Ends if unused', value: signIn.idleExpiresAt },
        { key: 'ends', label: 'Ends', value: signIn.expiresAt },
      ];
    },
  },
}
</script>
