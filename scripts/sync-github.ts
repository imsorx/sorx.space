import type { DossierEntry } from '../src/types';

const REPOS_API = 'https://api.github.com/users/imsorx/repos?sort=pushed&per_page=12&type=owner';
const DATA_DIR = new URL('../src/data/', import.meta.url);

interface GitHubRepo {
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
}

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'sorx-space-sync' }
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

const SHORT_LANG: Record<string, string> = {
  TypeScript: 'TS',
  JavaScript: 'JS',
  Markdown: 'MD',
  Python: 'PY',
  Rust: 'RS',
  Shell: 'SH'
};

function shortLang(lang: string | null): string | null {
  if (!lang) return null;
  return SHORT_LANG[lang] ?? lang;
}

async function syncProjects() {
  const reposRaw = await fetchText(REPOS_API);
  if (reposRaw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(reposRaw);
    } catch {
      console.log('[sync] Invalid JSON from GitHub API; using local src/data/projects.json');
      return;
    }

    if (!Array.isArray(parsed)) {
      console.log('[sync] Unexpected payload from GitHub API; using local src/data/projects.json');
      return;
    }

    const repos = (parsed as GitHubRepo[])
      .filter((r) => !r.fork && !r.archived && r.name !== 'imsorx')
      .slice(0, 5);

    if (repos.length > 0) {
      const mapped: DossierEntry[] = repos.map((r) => {
        const meta = [shortLang(r.language), r.stargazers_count > 0 ? `★ ${r.stargazers_count}` : null]
          .filter(Boolean)
          .join(' · ');

        const links = [];
        const homepage = safeHttpUrl(r.homepage);
        const repoUrl = safeHttpUrl(r.html_url);
        if (homepage) {
          links.push({ label: 'Live ↗', url: homepage });
        }
        if (repoUrl) {
          links.push({ label: 'GitHub ↗', url: repoUrl });
        }

        return {
          title: r.name,
          meta,
          description: r.description ?? '',
          links
        };
      });

      await Bun.write(new URL('projects.json', DATA_DIR), `${JSON.stringify(mapped, null, 2)}\n`);
      console.log(`[sync] Updated src/data/projects.json (${mapped.length} repos from GitHub API)`);
      return;
    }
  }

  console.log('[sync] Using local src/data/projects.json (remote unavailable)');
}

await syncProjects();
