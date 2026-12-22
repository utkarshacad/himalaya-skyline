// Checks a pull request's description against the rules in docs/engineering-principles.md "Before merge".
// Used by CI (.github/workflows/pr-notes.yml), which reads the live description, so editing it is enough to re-run the check.
//   Reviewed: <commit> by <who>. <what they found>    needed unless the PR changes only docs
//   Large because: <reason>                           needed above MAX_LINES changed lines
//   Main red: <what this PR does about it>            needed while the last full test run on main has failed
// It checks that the notes exist and that the reviewed commit is in the PR. It cannot tell whether the review was any good.
const MAX_LINES = 400;

const isDoc = (f) => /\.md$/i.test(f) || f.startsWith('docs/') || /^LICENSE/.test(f);
// written by a tool or not text: its size says nothing about how hard the PR is to review
const isBulk = (f) => f.startsWith('assets/') || f.startsWith('tests/golden/') || /(^|\/)package-lock\.json$/.test(f);

// the text after "Label:" on its own line; the template's HTML comments are not answers
function note(body, label) {
  const text = (body || '').replace(/<!--[\s\S]*?-->/g, '');
  const m = new RegExp('^[ \\t>*_-]*' + label + ':[*_]*[ \\t]*(.*)$', 'im').exec(text);
  return m ? m[1].trim() : '';
}

// files: [{ name, lines }], commits: [full sha], mainRed: '' or the failed run's address -> [problem, ...]
function problems({ body, files, commits, mainRed }) {
  const out = [], code = files.filter((f) => !isDoc(f.name));
  if (code.length) {
    const m = /^`?([0-9a-f]{7,40})`?\s+by\s+(\S.*)$/i.exec(note(body, 'Reviewed'));
    if (!m) out.push('No review yet. Have a fresh session that did not write the code review it, then add the line "Reviewed: <commit> by <who>. <what they found>".');
    else if (!commits.some((c) => c.startsWith(m[1].toLowerCase()))) out.push('"Reviewed: ' + m[1] + '" is not a commit of this pull request. Name the commit the reviewer read.');
  }
  const lines = code.filter((f) => !isBulk(f.name)).reduce((n, f) => n + f.lines, 0);
  if (lines > MAX_LINES && !note(body, 'Large because')) out.push(lines + ' changed lines (docs and assets not counted), over ' + MAX_LINES + '. Split it, or add the line "Large because: <reason>".');
  if (mainRed && code.length && !note(body, 'Main red')) out.push('The last full test run on main failed: ' + mainRed + '. Fix that first, or add the line "Main red: <what this pull request does about it>".');
  return out;
}

async function main() {
  const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, PR_NUMBER: n } = process.env;
  const get = async (p) => {
    const r = await fetch('https://api.github.com/repos/' + repo + p, { headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('GitHub answered ' + r.status + ' for ' + p);
    return r.json();
  };
  const pages = async (p) => { const all = []; for (let i = 1; ; i++) { const part = await get(p + '?per_page=100&page=' + i); all.push(...part); if (part.length < 100) return all; } };
  const [pr, files, commits, runs] = await Promise.all([get('/pulls/' + n), pages('/pulls/' + n + '/files'), pages('/pulls/' + n + '/commits'),
    get('/actions/workflows/tests.yml/runs?branch=main&status=completed&per_page=100')]);
  const last = runs.workflow_runs.find((r) => r.conclusion !== 'cancelled' && r.conclusion !== 'skipped');   // a newer merge cancels a waiting run
  const list = problems({ body: pr.body, commits: commits.map((c) => c.sha), files: files.map((f) => ({ name: f.filename, lines: f.changes })),
    mainRed: last && last.conclusion !== 'success' ? last.html_url : '' });
  for (const p of list) console.log('::error::' + p);
  if (list.length) process.exit(1);
  console.log('Pull request notes are complete.');
}

module.exports = { problems, note, MAX_LINES };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
