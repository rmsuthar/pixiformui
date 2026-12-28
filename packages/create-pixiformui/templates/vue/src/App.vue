<script setup lang="ts">
import { ref } from 'vue';
import type { PixiFormConfig, PixiFormHandle } from 'pixiformui';
import { PixiForm } from 'pixiformui/vue';
import { formConfig } from './form';

const status = ref('');
const config: PixiFormConfig = {
  ...formConfig,
  on: {
    success: (e) => (status.value = e.result.message ?? 'Submitted.'),
    failure: () => (status.value = ''),
  },
};

const onReady = (handle: PixiFormHandle) => {
  const campaign = new URLSearchParams(location.search).get('utm_campaign');
  if (campaign) handle.get('source')?.setValue(campaign.slice(0, 64));
};
</script>

<template>
  <main>
    <header>
      <h1>{{name}}</h1>
      <p>A secure sign-up form built with PixiFormUI and Vue 3.</p>
    </header>
    <PixiForm :config="config" @ready="onReady" />
    <p role="status" aria-live="polite">{{ status }}</p>
    <footer>
      Edit <code>src/form.ts</code> and <code>shared/fields.js</code>.
      <a href="https://pixiformui.lets.gen.in/docs/">PixiFormUI docs</a>
    </footer>
  </main>
</template>
