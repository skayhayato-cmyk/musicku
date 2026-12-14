// Artist, album, playlist and long song lists
import { getYTMusic, getCached, setCached } from './ytmusic.js';
import {
  nextPageToken,
  parseArtistPage,
  parseGridReleases,
  parsePlaylistHeader,
  parseSongRows,
  ParsedRelease,
} from './ytParse.js';

const SONG_SEARCH_PARAMS = 'Eg-KAQwIARAAGAAgACgAMABqChAEEAMQCRAFEAo%3D';

const key = (value: string) => (value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Never let one slow or broken part hold up the whole page */
function soft<T>(work: Promise<T>, fallback: T, ms = 6000): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work
      .then((v) => resolve(v))
      .catch(() => resolve(fallback))
      .finally(() => clearTimeout(timer));
  });
}

async function request(endpoint: 'browse' | 'search', body: any = {}, query: any = {}) {
  const yt: any = await getYTMusic();
  return yt.constructRequest(endpoint, body, query);
}

export function uniqueSongs<T extends { videoId?: string; name?: string; duration?: number | null }>(
  songs: T[]
): T[] {
  const ids = new Set<string>();
  const titles = new Map<string, number[]>();
  return songs.filter((song) => {
    if (!song?.videoId || ids.has(song.videoId)) return false;
    ids.add(song.videoId);
    // The same recording is often listed on several releases
    const title = key(song.name || '');
    const lengths = titles.get(title) || [];
    if (song.duration && lengths.some((d) => Math.abs(d - song.duration!) <= 2)) return false;
    titles.set(title, [...lengths, song.duration || -99]);
    return true;
  });
}

/** Song search over several pages (YT Music gives about 20 per page) */
export async function searchManySongs(query: string, pages = 3): Promise<any[]> {
  const yt = await getYTMusic();
  const first = soft<any[]>(yt.searchSongs(query), []);
  const more = soft<any[]>(
    (async () => {
      let data = await request('search', { query, params: SONG_SEARCH_PARAMS });
      const found: any[] = parseSongRows(data);
      let token = nextPageToken(data);
      for (let page = 1; page < pages && token; page++) {
        data = await request('search', {}, { continuation: token, ctoken: token });
        const rows = parseSongRows(data);
        if (!rows.length) break;
        found.push(...rows);
        token = nextPageToken(data);
      }
      return found;
    })(),
    []
  );
  const [a, b] = await Promise.all([first, more]);
  return uniqueSongs([...a, ...b]);
}

/** Tracks of any playlist or release playlist (PL, OLAK, RD…) */
export async function loadPlaylist(playlistId: string, maxPages = 3) {
  const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`;
  let data = await request('browse', { browseId });
  const header = parsePlaylistHeader(data);
  const shelf = () => findShelf(data);
  const songs = parseSongRows(shelf());

  let token = nextPageToken(shelf());
  for (let page = 1; page < maxPages && token; page++) {
    data = await soft<any>(request('browse', { continuation: token }), null);
    const rows = data ? parseSongRows(data) : [];
    if (!rows.length) break;
    songs.push(...rows);
    token = nextPageToken(data);
  }
  if (!songs.length) {
    // Should YT Music change its layout, the library's own reader may still manage
    const yt = await getYTMusic();
    songs.push(...(await soft<any[]>(yt.getPlaylistVideos(browseId), [])));
  }
  return { header, songs };
}

// The page also carries suggested songs below the playlist itself; keep those out
function findShelf(data: any) {
  const two = data?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents;
  return two?.sectionListRenderer?.contents?.[0] || data;
}

function creditedTo(song: any, artistId: string, name: string): boolean {
  if (song?.artist?.artistId === artistId) return true;
  const credit = key(song?.artist?.name || '');
  const wanted = key(name);
  return Boolean(wanted) && credit.split(',').some((c) => c === wanted);
}

export async function loadArtist(artistId: string) {
  const cacheKey = `artist2:${artistId}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const raw = await soft<any>(request('browse', { browseId: artistId }), null);
  const page = raw ? parseArtistPage(raw) : null;
  const basic: any = page?.name ? null : await soft<any>(yt.getArtist(artistId), null);
  const name = page?.name || basic?.name || '';
  if (!name) throw new Error('Artist not found');

  const [found, foundAlbums, ...grids] = await Promise.all([
    searchManySongs(name, 2),
    soft<any[]>(yt.searchAlbums(name), []),
    ...(page?.moreReleases || []).slice(0, 2).map((more) =>
      soft<ParsedRelease[]>(
        request('browse', { browseId: more.browseId, params: more.params }).then((d) =>
          parseGridReleases(d, more.single)
        ),
        []
      )
    ),
  ]);

  const mine = found.filter((s) => creditedTo(s, artistId, name));
  const durations = new Map(found.map((s) => [s.videoId, s]));
  const top = (page?.topSongs || []).map((s) => {
    const match: any = durations.get(s.videoId);
    return {
      ...s,
      artist: s.artist.name ? s.artist : { name, artistId },
      duration: s.duration || match?.duration || null,
    };
  });

  const releases = new Map<string, any>();
  const addRelease = (r: any) => {
    const id = key(r.name) + (r.year || '');
    if (!releases.has(id)) releases.set(id, { ...r, artist: { name, artistId } });
  };
  [...grids.flat(), ...(page?.releases || [])].forEach(addRelease);
  foundAlbums
    .filter((a: any) => a?.artist?.artistId === artistId && a?.albumId?.startsWith('MPREb'))
    .forEach((a: any) => addRelease({ ...a, type: 'ALBUM' }));

  const result = {
    artist: {
      type: 'ARTIST',
      artistId,
      name,
      thumbnails: page?.thumbnails?.length ? page.thumbnails : basic?.thumbnails || [],
    },
    songs: uniqueSongs([...top, ...mine]),
    albums: [...releases.values()].sort((a, b) => (b.year || 0) - (a.year || 0)),
    allSongsId: page?.allSongsId || '',
  };
  setCached(cacheKey, result, 30 * 60 * 1000);
  return result;
}

/** Everything we can find by one artist, like the "all songs" list of other music apps */
export async function loadArtistSongs(artistId: string) {
  const cacheKey = `artist-songs:${artistId}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const page = await loadArtist(artistId);
  const name = page.artist.name;
  const releases: any[] = page.albums.slice(0, 30);

  const queue = [...releases];
  const fromReleases: any[] = [];
  const deadline = Date.now() + 12000;
  const worker = async () => {
    for (let r = queue.shift(); r && Date.now() < deadline; r = queue.shift()) {
      const tracks = await soft<any[]>(releaseTracks(r), [], 5000);
      fromReleases.push(
        ...tracks
          .map((t) => (t.artist?.name ? t : { ...t, artist: { name, artistId } }))
          .filter((t) => creditedTo(t, artistId, name))
          .map((t) => ({
            ...t,
            album: { name: r.name, albumId: r.albumId },
            thumbnails: t.thumbnails?.length ? t.thumbnails : r.thumbnails,
          }))
      );
    }
  };

  const [fromList, fromSearch] = await Promise.all([
    page.allSongsId
      ? soft<any[]>(loadPlaylist(page.allSongsId).then((p) => p.songs), [], 9000)
      : Promise.resolve([] as any[]),
    searchManySongs(name, 4),
    ...Array.from({ length: 6 }, worker),
  ]);

  const songs = uniqueSongs([
    ...page.songs,
    ...fromList.filter((s: any) => creditedTo(s, artistId, name)),
    ...(fromSearch as any[]).filter((s) => creditedTo(s, artistId, name)),
    ...fromReleases,
  ]);
  const result = { songs };
  setCached(cacheKey, result, 30 * 60 * 1000);
  return result;
}

async function releaseTracks(release: any): Promise<any[]> {
  if (release.playlistId?.startsWith('OLAK')) {
    const { songs } = await loadPlaylist(release.playlistId, 1);
    if (songs.length) return songs;
  }
  if (!release.albumId?.startsWith('MPREb')) return [];
  const yt = await getYTMusic();
  const album: any = await yt.getAlbum(release.albumId);
  return album?.songs || [];
}
