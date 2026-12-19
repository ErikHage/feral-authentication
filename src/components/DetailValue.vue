<template>
  <!-- ARIA can't name a plain element, so the value is a group, named by its label -->
  <fr-field-group
      size="small"
      :label="label"
      :label-id="id"
      :description="description"
      :description-id="`${id}-description`"
  >
    <div role="group" :aria-labelledby="id" :aria-describedby="description ? `${id}-description` : undefined">
      <slot/>
    </div>
  </fr-field-group>
</template>

<script>
import { useId } from "vue";
import { FrFieldGroup } from "@feral-auth/vue-components";

/**
 * A value that can't be changed, as text under its label rather than in a
 * field that looks editable. The value is the default slot: text, chips or
 * a link. A screen reader, and a spec, find it as the group its label
 * names. A description, such as why it can't be changed, goes under the
 * label and describes the group. Its id is unique in the app, so a page
 * may show it many times.
 */
export default {
  name: 'DetailValue',

  components: { FrFieldGroup },

  props: {
    label: { type: String, required: true },
    description: { type: String, default: undefined },
  },

  setup() {
    return { id: useId() };
  },
}
</script>
