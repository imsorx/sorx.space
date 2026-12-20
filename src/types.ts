export interface DossierLink {
  label: string;
  url: string;
}

export interface DossierEntry {
  title: string;
  meta: string;
  description: string;
  state: number;
  hud: string;
  links?: DossierLink[];
}

export interface RawTimelineEntry {
  year: number;
  range?: string;
  activity: string;
  vanue?: string | null;
  location?: string | null;
  highlights?: string[];
}

export interface ResourceItem {
  label: string;
  url?: string;
}

export interface ResourceCategory {
  title: string;
  note?: string;
  items: ResourceItem[];
  state: number;
  hud: string;
}

export interface ResourcesPayload {
  bookmarks: ResourceCategory[];
  setup: ResourceCategory[];
}
