export interface DossierLink {
  label: string;
  url: string;
}

export interface DossierEntry {
  title: string;
  meta: string;
  description: string;
  links?: DossierLink[];
}

export interface RawTimelineEntry {
  year: number;
  range?: string;
  activity: string;
  venue?: string | null;
  location?: string | null;
  highlights?: string[];
}

export interface SetupItem {
  label: string;
}

export interface SetupCategory {
  title: string;
  note?: string;
  items: SetupItem[];
}

export interface SteamRecentGame {
  app_id: number;
  name: string;
  playtime_2weeks_hours: number;
}

export interface SteamProfile {
  steam_id: string;
  username: string;
  display_name: string;
  profile_url: string;
  avatar_url: string;
  status: string;
  status_code: number;
  current_game?: string;
  current_game_id?: string;
  country?: string;
  level?: number;
  games_count?: number;
  total_playtime_hours?: number;
  recent_games?: SteamRecentGame[];
  is_public: boolean;
  last_logoff?: string;
  fetched_at: string;
}

export interface MusicTrack {
  title: string;
  artist: string;
  album?: string;
  artwork_url?: string;
  preview_url: string;
  spotify_url?: string;
  itunes_track_id?: number;
  duration_seconds?: number;
}
