import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Required only when pixiformui is linked via symlink (`file:../../dist-lib`) outside node_modules.
  resolve: { dedupe: ['react', 'react-dom'] },
});
