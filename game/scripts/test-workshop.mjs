// Keep unfinished-world browser checks separate from the packaged release.
import { createServer } from 'vite';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const suite = process.argv[2];
if (!['boards', 'worlds', 'factory'].includes(suite)) throw Error('Unknown workshop suite');
const server = await createServer({ mode: 'workshop', server: { host: '127.0.0.1', port: 5413, strictPort: true } });
try {
  await server.listen();
  const runs = suite === 'boards' ? [[], ['--phone']] : [[]];
  for (const args of runs) {
    const { stdout } = await promisify(execFile)(process.execPath,
      ['scripts/playtest-' + suite + '.mjs', '--dev', ...args, ...process.argv.slice(3)]);
    console.log(stdout);
  }
} finally {
  await server.close();
}
