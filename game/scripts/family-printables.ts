import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const site = new URL('../../site/', import.meta.url);
const guide = 'family/first-visits.html';
const market = 'family/market-day.html';
const lunch = 'family/village-lunch.html';
const sheet = 'family/field-notes.html';
const css = 'family/site.css';

// Bundle the same printable pages that are published on the website. Their
// in-game navigation stays inside the game’s offline service-worker scope.
function printable(path: string): string | undefined {
  if (path === css) return readFileSync(new URL('assets/site.css', site), 'utf8');
  const source = path === guide ? 'home-education/first-visits/index.html'
    : path === market ? 'home-education/market-day/index.html'
    : path === lunch ? 'home-education/village-lunch/index.html'
    : path === sheet ? 'schools/field-notes/index.html' : undefined;
  if (!source) return;
  const nav = '<nav class="site-nav"><div class="wrap"><a class="wordmark" href="../">Proovit</a>' +
    (path === guide ? '<a class="nav-link" href="field-notes.html">Observation sheets</a>'
      : '<a class="nav-link" href="first-visits.html">First visits</a>') + '</div></nav>';
  return readFileSync(new URL(source, site), 'utf8')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/, nav)
    .replace('href="../../assets/site.css"', 'href="site.css"')
    .replaceAll('href="../market-day/"', 'href="market-day.html"')
    .replaceAll('href="../village-lunch/"', 'href="village-lunch.html"')
    .replaceAll('href="../../schools/field-notes/"', 'href="field-notes.html"');
}

export function familyPrintables(): Plugin {
  return {
    name: 'family-printables',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]?.slice(1) ?? '';
        const body = printable(path);
        if (body === undefined) return next();
        res.setHeader('Content-Type', (path === css ? 'text/css' : 'text/html') + '; charset=utf-8');
        res.end(body);
      });
    },
    generateBundle() {
      for (const fileName of [guide, sheet, market, lunch, css]) {
        this.emitFile({type: 'asset', fileName, source: printable(fileName)!});
      }
    },
  };
}
