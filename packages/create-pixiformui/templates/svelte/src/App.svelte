<script lang="ts">
  import type { PixiFormConfig, PixiFormHandle } from 'pixiformui';
  import { pixiform } from 'pixiformui/svelte';
  import { formConfig } from './form';

  let status = $state('');
  const config: PixiFormConfig = {
    ...formConfig,
    on: {
      success: (e) => (status = e.result.message ?? 'Submitted.'),
      failure: () => (status = ''),
    },
  };

  const onReady = (handle: PixiFormHandle) => {
    const campaign = new URLSearchParams(location.search).get('utm_campaign');
    if (campaign) handle.get('source')?.setValue(campaign.slice(0, 64));
  };
</script>

<main>
  <header>
    <h1>{{name}}</h1>
    <p>A secure sign-up form built with PixiFormUI and Svelte.</p>
  </header>
  <div use:pixiform={{ config, onReady }}></div>
  <p role="status" aria-live="polite">{status}</p>
  <footer>
    Edit <code>src/form.ts</code> and <code>shared/fields.js</code>.
    <a href="https://pixiformui.lets.gen.in/docs/">PixiFormUI docs</a>
  </footer>
</main>
