/**
 * Browser-bundle build for the guild hall.
 *
 * dsh's own client packages import a shared preset from inside its repository
 * (`packages/client/tsdown.client.ts`), which a plugin living outside that
 * tree cannot reach. What matters is not the preset but the ARTIFACT CONTRACT
 * it produces, restated here:
 *
 *  - CJS, browser platform, emitted as exactly `lib/client.js`.
 *  - Wrapped in the loader handoff: the bundle calls
 *    `window.__ModuleLoader__.load({id, factory})` and receives an injected
 *    `require` that answers only the shared platform modules.
 *  - Those platform modules stay EXTERNAL so their runtime identity is the
 *    shell's, not a second copy — a duplicate React or slot registry would
 *    silently break rendering. Everything else must inline, because the
 *    injected require can answer nothing else.
 *
 * The id must equal the package name: the host serves this bundle at
 * `/plugins/<id>/client.js` and the loader matches the handoff by that id.
 *
 * @module dsh-rpg-client/tsdown.config
 */

import { defineConfig } from 'tsdown'

const ID = 'dsh-rpg-client'

/**
 * The shell's shared module table. Mirrors dsh's `PLATFORM_MODULES`; anything
 * absent here has to be inlined, so this list is the whole external policy.
 */
const PLATFORM_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-attachment',
  '@deepseek-ai/dsh-client-schema-form',
]

const MODE = process.env['NODE_ENV'] ?? 'production'

export default defineConfig([
  // Node half: the loader imports this to make the package a composition row.
  {
    name: ID,
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
  },
  // Browser half.
  {
    name: `${ID}/client`,
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    dts: false,
    sourcemap: true,
    clean: false,
    external: PLATFORM_MODULES,
    // tsdown auto-externalizes declared dependencies; anything the injected
    // require cannot answer must inline instead, so the table IS the rule.
    noExternal: (id: string) => (PLATFORM_MODULES.includes(id) ? undefined : true),
    define: {
      'process.env.NODE_ENV': JSON.stringify(MODE),
      'import.meta.env.MODE': JSON.stringify(MODE),
      'import.meta.env': JSON.stringify({ MODE }),
    },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(ID)}, factory: (require) => {`,
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])
