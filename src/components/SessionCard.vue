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
    <!-- Decoration: the title already names the application, so its alt is empty -->
    <template v-if="logo" #header-end>
      <fr-avatar :image="logo" square :size="56"/>
    </template>
    <!-- Nothing here can be changed, so each value is text under its label, not a field -->
    <fr-stack>
      <DetailValue label="Authorization">
        <fr-inline v-if="roles.length > 0" gap="small" wrap>
          <fr-chip v-for="role in roles" :key="role" size="small" :label="role"/>
        </fr-inline>
        <fr-text v-else muted>No roles</fr-text>
      </DetailValue>
      <DetailValue v-for="time in times" :key="time.key" :label="time.label">
        <fr-text>{{ localTime(time.value) }}</fr-text>
      </DetailValue>
    </fr-stack>
    <template #actions>
      <fr-btn color="danger" :disabled="current" @click="$emit('end', session.sessionId)">{{ endLabel }}</fr-btn>
    </template>
  </fr-card>
</template>

<script>
import { FrAvatar, FrBtn, FrCard, FrChip, FrInline, FrStack, FrText } from "@feral-auth/vue-components";
import DetailValue from "@/components/DetailValue.vue";
import { deviceLabel } from "@/utils/devices";
import { localTime } from "@/utils/dates";

/**
 * One session, as the user's own sessions page and an admin's page of a
 * user's sessions show it: titled by its application, under the device it
 * was signed in on. A session a client keeps renewing shows the sign-in it
 * renews. Its application's logo, when the page knows the application, is
 * at the top right. The current session can't be ended from here: that is
 * logging out. The session's id is left off the screen, but names the card
 * for assistive technology and is in its data-session-id, for debugging.
 */
export default {
  name: 'SessionCard',

  components: { DetailValue, FrAvatar, FrBtn, FrCard, FrChip, FrInline, FrStack, FrText },

  props: {
    session: { type: Object, required: true },
    applicationName: { type: String, required: true },
    // The application's image; none for an application the page doesn't know
    logo: { type: String, default: undefined },
    current: { type: Boolean, required: true },
    // What ending it is called on the page: Revoke, End
    endLabel: { type: String, required: true },
  },

  emits: ['end'],

  methods: {
    localTime,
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
