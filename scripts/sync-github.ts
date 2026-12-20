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

async function syncProjects() {
  const reposRaw = await fetchText(REPOS_API);
  if (reposRaw) {
    const repos = (JSON.parse(reposRaw) as GitHubRepo[])
      .filter((r) => !r.fork && !r.archived && r.name !== 'imsorx')
      .slice(0, 5);

    if (repos.length > 0) {
      const mapped: DossierEntry[] = repos.map((r, idx) => {
        const state = idx % 4;
        const meta = [r.language, r.stargazers_count > 0 ? `★ ${r.stargazers_count}` : null]
          .filter(Boolean)
          .join(' · ');

        const links = [{ label: 'GitHub ↗', url: r.html_url }];
        if (r.homepage) {
          links.unshift({ label: 'Live ↗', url: r.homepage });
        }

        return {
          title: r.name,
          meta,
          description: r.description ?? 'Open-source repository on GitHub.',
          state,
          hud: `STATE 0${state + 1} // ${r.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 16)}`,
          links
        };
      });

      await Bun.write(new URL('projects.json', DATA_DIR), JSON.stringify(mapped, null, 2));
      console.log(`[sync] Updated src/data/projects.json (${mapped.length} repos from GitHub API)`);
      return;
    }
  }

  console.log('[sync] Using local src/data/projects.json (remote unavailable)');
}

await syncProjects();
