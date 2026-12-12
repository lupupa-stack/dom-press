import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: { alias: { '@': resolve('.') } },
  plugins: [dts({ entryRoot: 'src', include: ['src/**/*.ts'] })],
  build: {
    target: 'es2022',
    lib: {
      entry: {
        index: resolve('./src/index.ts'),
        'keys/index': resolve('./src/keys/index.ts'),
        'styles/index': resolve('./src/styles/index.ts'),
        'translations/index': resolve('./src/translations/index.ts'),
      },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: { external: (id) => id === 'rxjs' || id.startsWith('rxjs/') },
  },
})
