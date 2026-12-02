// Manages the pinned copy of the backend's OpenAPI document that the API client is generated from.
//
//   node scripts/openapi.mjs pull --sha <backend commit>
//       Downloads the "openapi-<sha>" artifact from the backend CI run for that commit.
//       Needs the GitHub CLI (gh), signed in, and BACKEND_REPO set (for example owner/task-tracker-backend).
//   node scripts/openapi.mjs pull --file <path> [--sha <backend commit>]
//       Copies a locally exported document (backend: npm run build && npm run openapi:export).
//   node scripts/openapi.mjs verify
//       Fails if openapi/openapi.json no longer matches the hash recorded in openapi/source.json.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const SPEC_PATH = 'openapi/openapi.json';
const SOURCE_PATH = 'openapi/source.json';
const COMMIT_SHA = /^[0-9a-f]{40}$/;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function downloadArtifact(commit) {
  const repo = process.env.BACKEND_REPO;
  if (!repo) fail('Set BACKEND_REPO to the backend repository, for example owner/task-tracker-backend.');
  const dir = mkdtempSync(join(tmpdir(), 'openapi-'));
  try {
    execFileSync('gh', ['run', 'download', '--repo', repo, '--name', `openapi-${commit}`, '--dir', dir], {
      stdio: 'inherit',
    });
    return readFileSync(join(dir, 'openapi.json'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function pull({ sha, file }) {
  if (sha !== undefined && !COMMIT_SHA.test(sha)) fail('--sha must be a full 40-character commit SHA.');
  if (!file && !sha) fail('Pass --sha <backend commit> or --file <path>.');
  const bytes = file ? readFileSync(file) : downloadArtifact(sha);
  const document = JSON.parse(bytes.toString('utf8'));
  if (typeof document.openapi !== 'string') fail('The file is not an OpenAPI document.');
  writeFileSync(SPEC_PATH, bytes);
  const source = { backendCommit: sha ?? null, sha256: sha256(bytes) };
  writeFileSync(SOURCE_PATH, `${JSON.stringify(source, null, 2)}\n`);
  console.log(`Pinned ${SPEC_PATH} (backend commit ${source.backendCommit ?? 'not recorded'}). Now run: npm run api:generate`);
}

function verify() {
  const source = JSON.parse(readFileSync(SOURCE_PATH, 'utf8'));
  if (sha256(readFileSync(SPEC_PATH)) !== source.sha256) {
    fail(`${SPEC_PATH} does not match ${SOURCE_PATH}. Update it with "npm run api:pull", not by hand.`);
  }
  console.log(`${SPEC_PATH} matches its pin (backend commit ${source.backendCommit ?? 'not recorded'}).`);
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { sha: { type: 'string' }, file: { type: 'string' } },
});

if (positionals[0] === 'pull') pull(values);
else if (positionals[0] === 'verify') verify();
else fail('Usage: node scripts/openapi.mjs pull --sha <commit> | pull --file <path> [--sha <commit>] | verify');
