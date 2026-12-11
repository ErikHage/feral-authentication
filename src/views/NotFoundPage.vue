<template>
  <fr-page title="Page not found">
    <fr-stack align="start">
      <fr-text>There's no page at {{ $route.fullPath }}.</fr-text>
      <fr-btn :to="homePath">Go to the home page</fr-btn>
    </fr-stack>
  </fr-page>
</template>

<script>
import { FrBtn, FrPage, FrStack, FrText } from "@feral-auth/vue-components";
import { views } from "@/utils/constants";

export default {
  name: 'NotFoundPage',

  components: { FrBtn, FrPage, FrStack, FrText },

  data: () => ({
    homePath: views.home.path,
  }),
}
</script>
