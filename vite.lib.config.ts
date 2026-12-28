import { defineConfig } from 'vite';
import { resolve } from 'node:path';

/**
 * Library builds (npm run build:lib):
 *   dist-lib/pixiformui.js             ESM for bundlers (React/Angular/Vue apps); no dependencies
 *   dist-lib/pixiformui.standalone.js  ESM, minified, registers <pixi-form> (plain HTML)
 *   dist-lib/pixiformui-ssr.js         pixiformui/ssr: server-rendered placeholder (no DOM needed)
 *   dist-lib/pixiformui-file.js        pixiformui/file: encrypted file uploads; imports the core from 'pixiformui'
 *   dist-lib/pixiformui-file.standalone.js  standalone + file uploads, for plain HTML (one script)
 *   dist-lib/pixiformui-translate.js   pixiformui/translate: show a form in the visitor's language (no dependencies)
 *   dist-lib/pixiformui-locales.js     pixiformui/locales: built-in chrome locale packs (no dependencies)
 *   dist-lib/pixiformui-drafts.js      pixiformui/drafts: encrypted save-and-resume drafts (imports the core)
 *   dist-lib/pixiformui-react.js       pixiformui/react: React component & usePixiForm hook (react peer, imports core + ssr)
 *   dist-lib/pixiformui-vue.js         pixiformui/vue: Vue 3 component & usePixiForm composable (vue peer, imports core + ssr)
 *   dist-lib/pixiformui-svelte.js      pixiformui/svelte: Svelte 4/5 use:pixiform action (imports core)
 *   dist-lib/pixiformui-signature.js   pixiformui/signature: canvas signature pad control (imports the core)
 *   dist-lib/pixiformui-exam.js        pixiformui/exam: timed exams, one question per screen; imports the core from 'pixiformui'
 */
export default defineConfig(({ mode }) => {
  const standaloneFile = mode === 'standalone-file';
  const standalone = mode === 'standalone' || standaloneFile;
  const ssr = mode === 'ssr';
  const file = mode === 'file';
  const translate = mode === 'translate';
  const locales = mode === 'locales';
  const drafts = mode === 'drafts';
  const react = mode === 'react';
  const vue = mode === 'vue';
  const svelte = mode === 'svelte';
  const signature = mode === 'signature';
  const exam = mode === 'exam';
  // pixiformui/file, pixiformui/exam, pixiformui/react, pixiformui/vue, pixiformui/svelte and pixiformui/signature share the app's copy of the core (one Control class, one renderer).
  const isCore = (id: string) => id === '../index' || id === './index' || /[\\/]src[\\/]lib[\\/]index(\.ts)?$/.test(id);
  const isSsr = (id: string) => id === './ssr' || /[\\/]src[\\/]lib[\\/]ssr(\.ts)?$/.test(id);
  const externalPlugin =
    file || exam || react || vue || svelte || signature
      ? [
          {
            name: 'pixiformui-core-external',
            enforce: 'pre' as const,
            resolveId: (id: string) => {
              if (isCore(id)) return { id: 'pixiformui', external: true };
              if ((react || vue) && isSsr(id)) return { id: 'pixiformui/ssr', external: true };
              if (react && (id === 'react' || id.startsWith('react/'))) return { id, external: true };
              if (vue && (id === 'vue' || id.startsWith('vue/'))) return { id, external: true };
              return null;
            },
          },
        ]
      : [];
  return {
    publicDir: false,
    plugins: externalPlugin,
    build: {
      outDir: 'dist-lib',
      emptyOutDir: false,
      target: 'es2022',
      sourcemap: true,
      // Bundler entries stay unminified (the app minifies), but comments are stripped:
      // the docs live in the shipped .d.ts files, and prose cost ~7.5 KB gzip on the core.
      minify: 'terser',
      terserOptions: standalone ? { compress: { passes: 3, ecma: 2022, unsafe_arrows: true, module: true }, mangle: { toplevel: true } } : { compress: false, mangle: false, format: { comments: /@__PURE__|#__PURE__/ } },
      lib: {
        entry: resolve(__dirname, exam ? 'src/lib/exam/index.ts' : signature ? 'src/lib/signature.ts' : svelte ? 'src/lib/svelte.ts' : vue ? 'src/lib/vue.ts' : react ? 'src/lib/react.ts' : locales ? 'src/lib/locales/index.ts' : drafts ? 'src/lib/drafts.ts' : translate ? 'src/lib/translate.ts' : file ? 'src/lib/file/index.ts' : ssr ? 'src/lib/ssr.ts' : standaloneFile ? 'src/lib/standalone-file.ts' : standalone ? 'src/lib/standalone.ts' : 'src/lib/index.ts'),
        formats: ['es'],
        fileName: () => (exam ? 'pixiformui-exam.js' : signature ? 'pixiformui-signature.js' : svelte ? 'pixiformui-svelte.js' : vue ? 'pixiformui-vue.js' : react ? 'pixiformui-react.js' : locales ? 'pixiformui-locales.js' : drafts ? 'pixiformui-drafts.js' : translate ? 'pixiformui-translate.js' : file ? 'pixiformui-file.js' : ssr ? 'pixiformui-ssr.js' : standaloneFile ? 'pixiformui-file.standalone.js' : standalone ? 'pixiformui.standalone.js' : 'pixiformui.js'),
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
          ...(react ? { banner: "'use client';" } : {}),
        },
      },
    },
  };
});
