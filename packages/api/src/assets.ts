/**
 * The guild's static asset route: the display faces the browser half paints in.
 *
 * The client half is a single JS bundle, and dsh serves it by package name —
 * there is no seam that publishes files sitting NEXT to that bundle. So the
 * host registers a route for them, the same documented way the API bridge gets
 * one ("other plugins register every functional route").
 *
 * Why files at all, rather than the usual data-URI trick: a Chinese display
 * face is megabytes. Google's CJK builds are split into ~100 unicode-range
 * slices, and keeping that split is the entire point — the browser fetches
 * only the ranges a screen actually paints, so a board of Latin and digits
 * costs tens of KB rather than the whole family. Inlining would force all of
 * it into the bundle, every load. The scene paintings are here for the same
 * reason: base64 in the bundle would cost every load what an <img> tag gets
 * cached for free.
 *
 * Posture matches the carrier: loopback by default, no auth, read-only, GET
 * and HEAD only. Binding the web server to `0.0.0.0` exposes this route too —
 * it serves nothing but the guild's own fonts, artwork and licences.
 *
 * @module dsh-rpg-api/assets
 */

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, normalize, resolve, sep } from 'node:path'
import type { ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'

/** Where the browser asks for them. */
export const ASSET_ROUTE = '/rpg-asset'

/**
 * Only these leave the process. An allow-list rather than a deny-list because
 * the directory is resolved from a package root — if that ever resolves
 * somewhere unexpected, an extension check is the difference between serving
 * nothing and serving somebody's source tree.
 */
const TYPES: Readonly<Record<string, string>> = {
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
}

/**
 * The client package's `assets/` directory.
 *
 * Resolved through the package graph rather than as a path relative to this
 * file: the two packages are separate installs, and `../../client/assets`
 * would only be true in the development monorepo.
 */
function assetRoot(): string {
  const require = createRequire(import.meta.url)
  return join(dirname(require.resolve('dsh-rpg-client/package.json')), 'assets')
}

function fail(res: ServerResponse, status: number, reason: string): void {
  const body = `${status}: ${reason}\n`
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

/**
 * Mount the asset route.
 *
 * The root is resolved once, at mount, and a failure to resolve it is reported
 * on every request with its reason rather than swallowed — a missing font
 * directory shows up as unstyled headings, which is exactly the kind of silent
 * degradation this project refuses (CLAUDE.md §7).
 */
export function serveAssets(ctx: Context): void {
  let root: string | undefined
  let rootError: string | undefined
  try {
    root = resolve(assetRoot())
  } catch (error: unknown) {
    rootError = `guild assets are unreachable: ${String(error)}`
    ctx.logger?.warn?.('rpg-api: %s', rootError)
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ASSET_ROUTE,
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        fail(res, 405, 'use GET')
        return
      }
      if (root === undefined) {
        fail(res, 500, rootError ?? 'guild assets are unreachable')
        return
      }

      // Strip the prefix and any query, then decode ONCE — decoding after
      // normalising would let `%2e%2e` walk back out of the root.
      const path = (req.url ?? '').split('?')[0] ?? ''
      let rel: string
      try {
        rel = decodeURIComponent(path.slice(ASSET_ROUTE.length))
      } catch {
        fail(res, 400, 'malformed path')
        return
      }

      const target = resolve(join(root, normalize(rel)))
      if (target !== root && !target.startsWith(root + sep)) {
        fail(res, 403, 'outside the asset root')
        return
      }

      const dot = target.lastIndexOf('.')
      const type = dot === -1 ? undefined : TYPES[target.slice(dot).toLowerCase()]
      if (type === undefined) {
        fail(res, 404, 'not an asset the guild serves')
        return
      }

      let size: number
      try {
        const info = await stat(target)
        if (!info.isFile()) throw new Error('not a file')
        size = info.size
      } catch {
        fail(res, 404, `no such asset: ${rel}`)
        return
      }

      res.writeHead(200, {
        'content-type': type,
        'content-length': size,
        // A slice's bytes never change under its name; only a font swap does,
        // and that changes the file set. A week is long enough to matter and
        // short enough to recover from without teaching anyone about caches.
        'cache-control': 'public, max-age=604800',
      })
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      createReadStream(target).pipe(res)
    },
  }))
}
