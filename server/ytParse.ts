// Reads YT Music responses directly. ytmusic-api's own parsers give wrong album ids on artist
// pages and fail on playlists, so those pages are read here.

export interface ParsedSong {
  type: 'SONG';
  videoId: string;
  name: string;
  artist: { name: string; artistId?: string };
  album?: { name: string; albumId: string };
  duration: number | null;
  thumbnails: any[];
}

export interface ParsedRelease {
  type: 'ALBUM';
  albumId: string;
  playlistId?: string;
  name: string;
  year?: number;
  isSingle: boolean;
  thumbnails: any[];
  artist?: { name: string; artistId?: string };
}

export function findAll(node: any, key: string, out: any[] = []): any[] {
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === key) out.push(v);
      findAll(v, key, out);
    }
  }
  return out;
}

const runsOf = (column: any): any[] =>
  column?.musicResponsiveListItemFlexColumnRenderer?.text?.runs ||
  column?.musicResponsiveListItemFixedColumnRenderer?.text?.runs ||
  [];

const textOf = (value: any): string => (value?.runs || []).map((r: any) => r.text).join('');

const pageTypeOf = (run: any): string =>
  run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
    ?.browseEndpointContextMusicConfig?.pageType || '';

const browseIdOf = (run: any): string => run?.navigationEndpoint?.browseEndpoint?.browseId || '';

const thumbsOf = (node: any): any[] => findAll(node, 'thumbnails')[0] || [];

const DURATION = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/;

export function parseDuration(text: string): number | null {
  const m = DURATION.exec((text || '').trim());
  if (!m) return null;
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

// "616K views", "894 rb x ditonton", "Song", "•" and the like are not artist names
const NOT_A_NAME = /^\s*([•·,&]|and|dan|song|video|lagu)\s*$|\b(views|plays|ditonton|diputar)\b/i;

/** One row of a song list (playlist, album, artist shelf, search results) */
export function parseListItem(row: any): ParsedSong | null {
  const videoId =
    row?.playlistItemData?.videoId ||
    findAll(row?.overlay, 'watchEndpoint')[0]?.videoId ||
    findAll(row?.flexColumns?.[0], 'watchEndpoint')[0]?.videoId;
  const columns: any[][] = (row?.flexColumns || []).map(runsOf);
  const title = columns[0]?.[0]?.text;
  if (!videoId || !title) return null;

  const rest = columns.slice(1).flat();
  const artists = rest.filter((r) => /ARTIST|USER_CHANNEL/.test(pageTypeOf(r)));
  const albumRun = rest.find((r) => pageTypeOf(r).includes('ALBUM'));
  const plainNames = (columns[1] || []).filter(
    (r) => !NOT_A_NAME.test(r.text) && !DURATION.test(r.text) && !pageTypeOf(r).includes('ALBUM')
  );
  const names = (artists.length ? artists : plainNames).map((r) => r.text);

  const durationRun = [...(row?.fixedColumns || []).flatMap(runsOf), ...rest].find((r) =>
    DURATION.test(r.text)
  );

  return {
    type: 'SONG',
    videoId,
    name: title,
    artist: {
      name: names.join(', '),
      ...(browseIdOf(artists[0]) ? { artistId: browseIdOf(artists[0]) } : {}),
    },
    ...(albumRun ? { album: { name: albumRun.text, albumId: browseIdOf(albumRun) } } : {}),
    duration: parseDuration(durationRun?.text || ''),
    thumbnails: thumbsOf(row?.thumbnail),
  };
}

export const parseSongRows = (data: any): ParsedSong[] =>
  findAll(data, 'musicResponsiveListItemRenderer')
    .map(parseListItem)
    .filter((s): s is ParsedSong => Boolean(s));

/** A card in a carousel or grid that opens an album or single */
function parseRelease(card: any): ParsedRelease | null {
  const titleRun = card?.title?.runs?.[0];
  const albumId = card?.navigationEndpoint?.browseEndpoint?.browseId || browseIdOf(titleRun);
  const playlistId = findAll(card?.thumbnailOverlay, 'watchPlaylistEndpoint')[0]?.playlistId;
  // Only releases: playlists open a VL id, videos have no browse id at all
  const isRelease = albumId?.startsWith('MPREb') || String(playlistId || '').startsWith('OLAK');
  if (!titleRun?.text || !isRelease) return null;

  const subtitle = textOf(card.subtitle);
  const year = Number(/\b(19|20)\d{2}\b/.exec(subtitle)?.[0]) || undefined;
  return {
    type: 'ALBUM',
    albumId: albumId?.startsWith('MPREb') ? albumId : playlistId,
    ...(playlistId ? { playlistId } : {}),
    name: titleRun.text,
    year,
    isSingle: /\b(single|ep|singel)\b/i.test(subtitle),
    thumbnails: thumbsOf(card.thumbnailRenderer),
  };
}

export function parseArtistPage(data: any) {
  const header =
    data?.header?.musicImmersiveHeaderRenderer || data?.header?.musicVisualHeaderRenderer;
  const sections: any[] =
    data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents || [];

  const topSongs: ParsedSong[] = [];
  const releases: ParsedRelease[] = [];
  const moreReleases: { browseId: string; params?: string; single: boolean }[] = [];
  let allSongsId = '';

  for (const section of sections) {
    const shelf = section.musicShelfRenderer;
    if (shelf) {
      topSongs.push(...parseSongRows(shelf));
      const link = shelf.title?.runs?.[0] ? browseIdOf(shelf.title.runs[0]) : '';
      allSongsId ||= link || shelf.bottomEndpoint?.browseEndpoint?.browseId || '';
      continue;
    }
    const carousel = section.musicCarouselShelfRenderer;
    if (!carousel) continue;
    const found = (carousel.contents || [])
      .map((c: any) => parseRelease(c.musicTwoRowItemRenderer))
      .filter(Boolean) as ParsedRelease[];
    if (!found.length) continue;

    const head = carousel.header?.musicCarouselShelfBasicHeaderRenderer;
    const single = /single|singel|\bep\b/i.test(textOf(head?.title));
    releases.push(...found.map((r) => ({ ...r, isSingle: single || r.isSingle })));
    const more = head?.moreContentButton?.buttonRenderer?.navigationEndpoint?.browseEndpoint;
    if (more?.browseId) moreReleases.push({ browseId: more.browseId, params: more.params, single });
  }

  return {
    name: textOf(header?.title),
    thumbnails: thumbsOf(header?.thumbnail) as any[],
    topSongs,
    allSongsId,
    releases,
    moreReleases,
  };
}

export const parseGridReleases = (data: any, single: boolean): ParsedRelease[] =>
  findAll(data, 'musicTwoRowItemRenderer')
    .map(parseRelease)
    .filter(Boolean)
    .map((r) => ({ ...(r as ParsedRelease), isSingle: single || (r as ParsedRelease).isSingle }));

/** Token for the next page of a long list */
export function nextPageToken(data: any): string {
  return (
    findAll(data, 'nextContinuationData')[0]?.continuation ||
    findAll(data, 'continuationCommand')[0]?.token ||
    ''
  );
}

export function parsePlaylistHeader(data: any) {
  const header =
    findAll(data, 'musicResponsiveHeaderRenderer')[0] ||
    findAll(data, 'musicDetailHeaderRenderer')[0];
  if (!header) return null;
  const artistRun = header.straplineTextOne?.runs?.[0];
  const year = Number(/\b(19|20)\d{2}\b/.exec(textOf(header.subtitle))?.[0]) || undefined;
  return {
    name: textOf(header.title),
    year,
    thumbnails: thumbsOf(header.thumbnail) as any[],
    artist: artistRun
      ? { name: artistRun.text, artistId: browseIdOf(artistRun) || undefined }
      : undefined,
  };
}
