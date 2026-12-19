"""Archive the stamped offline build. Include only explicitly staged public files."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import posixpath
import json
import re
from urllib.parse import urlsplit, unquote
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

game = Path(__file__).resolve().parents[1]
usb = game / 'dist-usb'
stamp = re.search(rb'name="little-acres-build" content="([a-f0-9]{12})"',
                  (usb / 'site/play/index.html').read_bytes())
if not stamp:
    raise ValueError('Build the portable folder first')
version = stamp[1].decode()
release = game.parent / 'dist' / ('proovit-' + version)
release.mkdir(parents=True, exist_ok=True)
sums = []


class Page(HTMLParser):
    def __init__(self, data):
        super().__init__()
        self.ids = set()
        self.links = []
        self.feed(data.decode('utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key == 'id':
                if value in self.ids:
                    raise ValueError(f'Duplicate element id {value}')
                self.ids.add(value)
            if key in ('href', 'src', 'poster') and value:
                self.links.append(value)


def check_links(files):
    # Work from the archive inventory. A local checkout can mask a page
    # or illustration missing from the public copy. Skip external links.
    pages = {key: Page(data) for key, data in files.items() if key.endswith('.html')}
    checked = 0
    for path, page in pages.items():
        for href in page.links:
            link = urlsplit(href)
            if link.scheme or link.netloc:
                continue
            relative = unquote(link.path)
            target = posixpath.normpath(posixpath.join(posixpath.dirname(path), relative)) if relative else path
            if target == '.':
                target = 'index.html'
            elif target + '/index.html' in files:
                target += '/index.html'
            if target not in files:
                raise ValueError(f'{path} links to missing file {href}')
            if target in pages and link.fragment and unquote(link.fragment) not in pages[target].ids:
                raise ValueError(f'{path} links to missing section {href}')
            checked += 1
    print(len(pages), 'pages,', checked, 'local links and images checked')


def archive(name, files):
    target = release / f'proovit-{name}-{version}.zip'
    with ZipFile(target, 'w', compression=ZIP_DEFLATED) as out:
        for path, data in sorted(files.items()):
            # No build-machine paths, timestamps or ownership metadata.
            info = ZipInfo(path)
            info.external_attr = 0o100644 << 16
            out.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as test:
        if sorted(test.namelist()) != sorted(files) or any(test.read(k) != v for k, v in files.items()):
            raise ValueError('Archive failed verification ' + name)
    sums.append(sha256(target.read_bytes()).hexdigest() + '  ' + target.name)
    print(target.relative_to(game.parent), len(files), 'files verified')


# Only the public inventory embedded by stage-offline.mjs is eligible.
start = (usb / 'start.mjs').read_bytes()
source = (game / 'scripts/offline-launcher.mjs').read_bytes() + b'\nserve('
if not start.startswith(source) or not start.endswith(b');\n'):
    raise ValueError('Restage the current launcher')
inventory = json.loads(start[len(source):-3])
site = {}
for path, digest in inventory.items():
    if not re.fullmatch(r'(?:[\w-]+/)*[\w.-]+', path) or path.endswith(('.proovit', '.map')):
        raise ValueError('Unexpected public asset')
    data = (usb / 'site' / path).read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError('Incomplete staged file ' + path)
    site[path] = data
check_links(site)
archive('offline', {**{'site/' + k: v for k, v in site.items()},
                    'START.txt': (usb / 'START.txt').read_bytes(), 'start.mjs': start})
content = (game.parent / 'LICENSE-CONTENT').read_bytes()
archive('site', {**site, 'LICENSE': (game / 'LICENSE').read_bytes(),
                 'LICENSE-CONTENT': content, 'THREE-LICENSE': (game / 'node_modules/three/LICENSE').read_bytes()})
papers = {f'{size}/{title}.pdf': (release / 'print' / size / (title + '.pdf')).read_bytes()
          for size in ('A4', 'Letter')
          for title in ('home-education', 'schools', 'kitchen-table-cafe', 'market-day', 'village-lunch', 'optional-notes')}
for path, data in papers.items():
    if not data.startswith(b'%PDF-') or b'file://' in data.lower() or str(game).encode() in data:
        raise ValueError(f'Invalid PDF or local machine path in {path}')
archive('guides', {**papers, 'LICENSE-CONTENT': content})
(release / 'SHA256SUMS').write_text('\n'.join(sums) + '\n', encoding='ascii')
