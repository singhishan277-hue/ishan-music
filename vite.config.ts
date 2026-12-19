import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'

const tauriConf = JSON.parse(
  readFileSync(new URL('./src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
) as { version: string }

/* --------------------------------------------------------------------------
   Browser-only search bridge. The desktop app searches through Rust
   (src-tauri/src/search.rs). When the UI runs in a plain browser there is no
   Rust side, so this dev/preview middleware answers the same YouTube Music
   search request and returns the same SearchResults shape. The Tauri app
   never calls these routes.
   -------------------------------------------------------------------------- */

type Json = Record<string, any>

const YTM_SEARCH = 'https://music.youtube.com/youtubei/v1/search'
const YTM_SUGGEST = 'https://music.youtube.com/youtubei/v1/music/get_search_suggestions'
const YTM_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Referer: 'https://music.youtube.com/',
  Origin: 'https://music.youtube.com',
}
const webRemixContext = () => ({ client: { clientName: 'WEB_REMIX', clientVersion: '1.20240101.01.00' } })
const FILTER_PARAMS: Record<string, string> = {
  song: 'EgWKAQIIAWoMEA4QChADEAQQCRAF',
  video: 'EgWKAQIQAWoMEA4QChADEAQQCRAF',
  album: 'EgWKAQIYAWoMEA4QChADEAQQCRAF',
  artist: 'EgWKAQIgAWoMEA4QChADEAQQCRAF',
  playlist: 'EgWKAQIoAWoMEA4QChADEAQQCRAF',
}

interface Result {
  videoId: string
  title: string
  artist: string
  artists?: Array<{ name: string; browseId: string }>
  thumbnailUrl: string
  playlistId?: string
  itemType?: string
}
interface Results {
  top?: Result
  songs: Result[]
  videos: Result[]
  artists: Result[]
  albums: Result[]
  playlists: Result[]
  continuation?: string
}

const upscaleThumb = (url: string) => {
  if (!url) return ''
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    const w = url.lastIndexOf('=w')
    const s = url.lastIndexOf('=s')
    if (w >= 0) return `${url.slice(0, w)}=w800-h800-l90-rj`
    if (s >= 0) return `${url.slice(0, s)}=s800-l90-rj`
  }
  return url
}

function thumbOf(node: Json): string {
  const arr: Json[] | undefined =
    node?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ??
    node?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails ??
    node?.thumbnail?.thumbnails
  const raw = Array.isArray(arr) ? (arr[arr.length - 1]?.url ?? arr[0]?.url ?? '') : ''
  return upscaleThumb(String(raw))
}

function subtitleParts(runs: Json[] | undefined): string[] {
  const text = (runs ?? []).map((r) => r?.text ?? '').join('')
  const typeWords = ['Song', 'Video', 'Artist', 'Album', 'Single', 'EP', 'Playlist']
  const parts = text.split(/[•·]/).map((p) => p.trim()).filter(Boolean)
  if (parts[0] && typeWords.some((w) => w.toLowerCase() === parts[0].toLowerCase())) parts.shift()
  return parts
}

function artistRefs(runs: Json[] | undefined) {
  const out: Array<{ name: string; browseId: string }> = []
  for (const run of runs ?? []) {
    const browse = run?.navigationEndpoint?.browseEndpoint
    const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType
    const id = browse?.browseId
    if (!id || !String(id).startsWith('UC') || pageType === 'MUSIC_PAGE_TYPE_USER_CHANNEL') continue
    const name = String(run?.text ?? '').trim()
    if (!name || out.some((a) => a.browseId === id)) continue
    out.push({ name, browseId: String(id) })
  }
  return out
}

function entryFromParts(
  title: string,
  subtitleRuns: Json[] | undefined,
  browse: Json | undefined,
  watch: Json | undefined,
  thumbnailUrl: string,
): { kind: keyof Results; result: Result } | null {
  if (browse) {
    const browseId = browse?.browseId
    const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType
    if (!browseId || !pageType) return null
    const parts = subtitleParts(subtitleRuns)
    if (pageType === 'MUSIC_PAGE_TYPE_ARTIST') {
      return {
        kind: 'artists',
        result: {
          videoId: '',
          title,
          artist: parts.join(' • '),
          artists: [{ name: title, browseId: String(browseId) }],
          thumbnailUrl,
          playlistId: String(browseId),
          itemType: 'artist',
        },
      }
    }
    if (pageType === 'MUSIC_PAGE_TYPE_ALBUM') {
      return {
        kind: 'albums',
        result: {
          videoId: '',
          title,
          artist: parts[0] ?? '',
          artists: artistRefs(subtitleRuns),
          thumbnailUrl,
          playlistId: String(browseId),
          itemType: 'album',
        },
      }
    }
    if (pageType === 'MUSIC_PAGE_TYPE_PLAYLIST') {
      return {
        kind: 'playlists',
        result: {
          videoId: '',
          title,
          artist: parts[0] ?? '',
          thumbnailUrl,
          playlistId: String(browseId).replace(/^VL/, ''),
          itemType: 'playlist',
        },
      }
    }
    return null
  }
  if (!watch) return null
  const videoId = watch?.videoId
  if (!videoId) return null
  const videoType =
    watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType ?? 'MUSIC_VIDEO_TYPE_ATV'
  if (videoType === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') return null
  const kind = videoType === 'MUSIC_VIDEO_TYPE_ATV' ? 'songs' : 'videos'
  const parts = subtitleParts(subtitleRuns)
  return {
    kind,
    result: {
      videoId: String(videoId),
      title,
      artist: parts[0] ?? 'Unknown Artist',
      artists: artistRefs(subtitleRuns),
      thumbnailUrl,
      itemType: 'song',
    },
  }
}

function rowResult(row: Json) {
  const titleRun = row?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]
  const title = titleRun?.text
  if (typeof title !== 'string') return null
  const subtitleRuns = row?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
  const browse = row?.navigationEndpoint?.browseEndpoint
  const watch =
    row?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
      ?.watchEndpoint ?? titleRun?.navigationEndpoint?.watchEndpoint
  return entryFromParts(title, subtitleRuns, browse, watch, thumbOf(row))
}

function cardResult(card: Json) {
  const titleRun = card?.title?.runs?.[0]
  const title = titleRun?.text
  if (typeof title !== 'string') return null
  const subtitleRuns = card?.subtitle?.runs
  const browse = titleRun?.navigationEndpoint?.browseEndpoint
  const watch = titleRun?.navigationEndpoint?.watchEndpoint
  return entryFromParts(title, subtitleRuns, browse, watch, thumbOf(card))
}

function continuationOf(shelf: Json): string | undefined {
  const token =
    shelf?.continuations?.[0]?.nextContinuationData?.continuation ??
    shelf?.continuations?.[0]?.reloadContinuationData?.continuation
  return typeof token === 'string' && token ? token : undefined
}

function sortRows(
  rows: Json[],
  cardRows: number,
  topArtist: { name: string; browseId: string } | undefined,
  out: Results,
) {
  const seen = new Set<string>()
  rows.forEach((row, index) => {
    const item = rowResult(row)
    if (!item) return
    const { kind, result } = item
    if (index < cardRows && (!result.artists || result.artists.length === 0) && topArtist) {
      result.artist = topArtist.name
      result.artists = [topArtist]
    }
    const key = result.videoId || result.playlistId || ''
    if (!key || seen.has(key)) return
    seen.add(key)
    ;(out[kind] as Result[]).push(result)
  })
}

function parseSearch(json: Json): Results {
  const out: Results = { songs: [], videos: [], artists: [], albums: [], playlists: [] }
  const sections: Json[] | undefined =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents
  if (!Array.isArray(sections)) return out
  const rows: Json[] = []
  let cardRows = 0
  let topArtist: { name: string; browseId: string } | undefined
  for (const section of sections) {
    if (section?.musicCardShelfRenderer) {
      const card = section.musicCardShelfRenderer
      const top = cardResult(card)
      if (top) {
        if (top.kind === 'artists') topArtist = top.result.artists?.[0]
        out.top = top.result
      }
      const items: Json[] = Array.isArray(card?.contents) ? card.contents : []
      for (const item of items) if (item?.musicResponsiveListItemRenderer) rows.push(item.musicResponsiveListItemRenderer)
      cardRows = rows.length
      continue
    }
    if (section?.musicShelfRenderer && out.continuation === undefined) {
      out.continuation = continuationOf(section.musicShelfRenderer)
    }
    const items: Json[] | undefined =
      section?.itemSectionRenderer?.contents ?? section?.musicShelfRenderer?.contents
    if (Array.isArray(items)) {
      for (const item of items) if (item?.musicResponsiveListItemRenderer) rows.push(item.musicResponsiveListItemRenderer)
    }
  }
  sortRows(rows, cardRows, topArtist, out)
  return out
}

function parseContinuation(json: Json): Results {
  const out: Results = { songs: [], videos: [], artists: [], albums: [], playlists: [] }
  const shelf = json?.continuationContents?.musicShelfContinuation
  if (!shelf) return out
  out.continuation = continuationOf(shelf)
  const items: Json[] = Array.isArray(shelf?.contents) ? shelf.contents : []
  const rows = items.filter((i) => i?.musicResponsiveListItemRenderer).map((i) => i.musicResponsiveListItemRenderer)
  sortRows(rows, 0, undefined, out)
  return out
}

function parseSuggestions(json: Json): string[] {
  const out: string[] = []
  const sections: Json[] = json?.contents ?? []
  for (const section of sections) {
    const items: Json[] =
      section?.searchSuggestionsSectionRenderer?.contents ?? section?.musicSearchSuggestionsSectionRenderer?.contents ?? []
    for (const item of items) {
      const q =
        item?.searchSuggestionRenderer?.navigationEndpoint?.searchEndpoint?.query ??
        item?.musicSearchSuggestionRenderer?.navigationEndpoint?.searchEndpoint?.query
      if (typeof q === 'string' && q.trim() && !out.includes(q.trim())) out.push(q.trim())
    }
  }
  return out
}

async function postJson(url: string, body: Json): Promise<Json> {
  const res = await fetch(url, { method: 'POST', headers: YTM_HEADERS, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`YouTube Music returned ${res.status}`)
  return (await res.json()) as Json
}

async function handleApi(req: any, res: any, next: () => void) {
  const url = new URL(req.url ?? '', 'http://localhost')
  if (!url.pathname.startsWith('/api/search')) return next()
  const send = (status: number, data: unknown) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(data))
  }
  try {
    if (url.pathname === '/api/search/more') {
      const token = url.searchParams.get('token')?.trim() ?? ''
      if (!token) return send(200, { songs: [], videos: [], artists: [], albums: [], playlists: [] })
      const json = await postJson(
        `${YTM_SEARCH}?ctoken=${encodeURIComponent(token)}&continuation=${encodeURIComponent(token)}&type=next`,
        { context: webRemixContext() },
      )
      return send(200, parseContinuation(json))
    }
    if (url.pathname === '/api/search/suggest') {
      const q = url.searchParams.get('q')?.trim() ?? ''
      if (!q) return send(200, [])
      const json = await postJson(YTM_SUGGEST, { context: webRemixContext(), input: q })
      return send(200, parseSuggestions(json))
    }
    if (url.pathname === '/api/search') {
      const q = url.searchParams.get('q')?.trim() ?? ''
      if (!q) return send(200, { songs: [], videos: [], artists: [], albums: [], playlists: [] })
      const filter = url.searchParams.get('filter') ?? ''
      const body: Json = { context: webRemixContext(), query: q }
      if (FILTER_PARAMS[filter]) body.params = FILTER_PARAMS[filter]
      const json = await postJson(YTM_SEARCH, body)
      return send(200, parseSearch(json))
    }
    return next()
  } catch (error) {
    send(502, { error: error instanceof Error ? error.message : 'Search failed' })
  }
}

function browserSearchPlugin(): Plugin {
  return {
    name: 'kishuu-browser-search',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handleApi(req, res, next))
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handleApi(req, res, next))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), browserSearchPlugin()],
  // Settings → About shows the same version the updater compares against.
  define: { __APP_VERSION__: JSON.stringify(tauriConf.version) },
  build: {
    rollupOptions: {
      // The menu bar popover and immersive mode get their own small bundles (never the full App).
      input: { main: 'index.html', tray: 'tray.html', immersive: 'immersive.html' },
    },
  },
  server: {
    port: 5743,
    strictPort: true, // fail fast instead of silently picking another
  },
})
