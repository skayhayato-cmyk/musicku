export interface Thumbnail {
  url: string;
  width?: number;
  height?: number;
}

export interface SongArtist {
  name: string;
  artistId?: string;
}

export interface SongAlbum {
  name: string;
  albumId?: string;
}

export interface Song {
  videoId: string;
  name: string;
  artist: SongArtist;
  album?: SongAlbum;
  duration?: number; // in seconds
  thumbnails: Thumbnail[];
}

export interface Artist {
  artistId: string;
  name: string;
  thumbnails: Thumbnail[];
  description?: string;
}

export interface Album {
  albumId: string;
  name: string;
  artist: SongArtist;
  year?: number | string;
  thumbnails: Thumbnail[];
  songs?: Song[];
}

export interface Playlist {
  playlistId: string;
  name: string;
  artist?: SongArtist;
  thumbnails: Thumbnail[];
  videoCount?: number;
  videos?: Song[];
  isCustom?: boolean;
  description?: string;
  createdAt?: number;
}

export interface HomeSection {
  title: string;
  contents?: Array<{
    type?: string;
    videoId?: string;
    playlistId?: string;
    albumId?: string;
    name?: string;
    title?: string;
    artist?: SongArtist | string;
    thumbnails?: Thumbnail[];
  }>;
}

export interface SyncedLyricLine {
  time: number; // in seconds
  text: string;
}

export interface LyricsData {
  plainLyrics: string | null;
  syncedLyrics: SyncedLyricLine[] | null;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type ActivePage = 'home' | 'search' | 'library' | 'album' | 'artist' | 'playlist' | 'liked' | 'poster';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type?: 'success' | 'info' | 'error';
}
