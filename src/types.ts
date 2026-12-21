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

export interface BookmarkItem {
  label: string;
  url: string;
}

export interface SetupItem {
  label: string;
}

export interface BookmarkCategory {
  title: string;
  note?: string;
  items: BookmarkItem[];
}

export interface SetupCategory {
  title: string;
  note?: string;
  items: SetupItem[];
}

export interface ResourcesPayload {
  bookmarks: BookmarkCategory[];
  setup: SetupCategory[];
}
