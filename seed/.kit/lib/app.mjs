// What users can open: every repo whose rules say how to start it and where it answers (team/rules/<repo>.json
// "app": { "start", "url" }). The start command runs in the repo, with KIT_TEAM set to the team folder.
import * as repos from './repos.mjs';

export function apps() {
  return repos
    .list()
    .map((r) => ({ repo: r.name, kind: r.kind, dir: r.dir, start: '', url: '', ...(repos.rules(r.name).app || {}) }))
    .filter((a) => a.url);
}
