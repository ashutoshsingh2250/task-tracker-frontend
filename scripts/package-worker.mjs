import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// Serwist bundles on demand. Do this once while esbuild and the worker source
// are available, then serve the result as a public file in the standalone image.
const server = spawn('next', ['start', '-H', '127.0.0.1', '-p', '3100'], { stdio: 'inherit' });
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch('http://127.0.0.1:3100/serwist/sw.js', { signal: AbortSignal.timeout(60000) })
      .catch((error) => {
        if (error.cause?.code !== 'ECONNREFUSED') throw error;
      });
    if (response) {
      if (!response.ok || !response.headers.get('content-type')?.includes('javascript')) throw new Error('Failed to package service worker');
      await mkdir('public/serwist', { recursive: true });
      await writeFile('public/serwist/sw.js', await response.text());
      break;
    }
    if (server.exitCode !== null || attempt === 59) throw new Error('Build server did not start');
    await delay(250);
  }
} finally {
  server.kill();
}
