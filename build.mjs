// Run node build.mjs --preview for GitHub Pages. Set SITE_URL for a production build.
import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import hours from './hours.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const preview = 'https://gevorg1990.github.io/salvi-chocolate/';
const name = 'Salvi Chocolate';
const title = 'Salvi Chocolate | Chocolate Shop & Gifts in Montrose, CA';
const description = 'Explore chocolate flavors, filled chocolates and baby shower gift boxes at Salvi Chocolate. Visit us at 3824 Ocean View Blvd in Montrose, CA.';
const imageAlt = 'Chocolate pouring over a pistachio and fruit center.';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function productionURL(value) {
  if (!value) throw Error('Set SITE_URL to the final HTTPS origin or use --preview.');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.username || url.password ||
      url.search || url.hash || !url.hostname.includes('.') || url.hostname.endsWith('.github.io') ||
      url.hostname === '127.0.0.1' || url.origin + '/' !== url.href) {
    throw Error('SITE_URL must be the HTTPS root of the production domain.');
  }
  return url.href;
}

function schedule(pair) {
  if (pair === null) return { '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00' };
  if (!Array.isArray(pair) || pair.length !== 2 ||
      !pair.every(time => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) || pair[0] >= pair[1]) {
    throw Error('Invalid opening hours in hours.js');
  }
  return { '@type': 'OpeningHoursSpecification', opens: pair[0], closes: pair[1] };
}

function storeHours() {
  const weekly = [];
  for (const day of days) {
    const spec = schedule(hours.weekly[day]);
    const prev = weekly.at(-1);
    if (prev && prev.opens === spec.opens && prev.closes === spec.closes) prev.dayOfWeek.push(day);
    else weekly.push({ ...spec, dayOfWeek: [day] });
  }
  const special = Object.entries(hours.specialHours).map(([date, pair]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw Error('Invalid date in hours.js');
    }
    return { ...schedule(pair), validFrom: date, validThrough: date };
  });
  const result = { openingHoursSpecification: weekly };
  if (special.length) result.specialOpeningHoursSpecification = special;
  return result;
}

function metadata(base, timetable) {
  const image = base + 'assets/chocolate-pour.jpg';
  const shop = {
    '@type': 'Store', '@id': base + '#store', name, url: base, description,
    image: [image, base + 'assets/pistachio-fruit.jpg', base + 'assets/gifts/balloons.webp'], logo: base + 'assets/salvi.svg',
    telephone: '+17472991916',
    address: {
      '@type': 'PostalAddress', streetAddress: '3824 Ocean View Blvd',
      addressLocality: 'Montrose', addressRegion: 'CA', postalCode: '91020', addressCountry: 'US'
    },
    sameAs: ['https://www.instagram.com/salvi_chocolate/', 'https://www.facebook.com/p/Salvi-61597473710032/'],
    ...timetable
  };
  const site = {
    '@type': 'WebSite', '@id': base + '#website', name, url: base, inLanguage: 'en-US',
    publisher: { '@id': shop['@id'] }
  };
  const schema = { '@context': 'https://schema.org', '@graph': [site, shop] };
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const fields = {
    description,
    'og:type': 'website', 'og:locale': 'en_US', 'og:site_name': name,
    'og:title': title, 'og:description': description, 'og:url': base,
    'og:image': image, 'og:image:type': 'image/jpeg', 'og:image:width': '1088',
    'og:image:height': '1088', 'og:image:alt': imageAlt,
    'twitter:card': 'summary', 'twitter:title': title, 'twitter:description': description,
    'twitter:image': image, 'twitter:image:alt': imageAlt
  };
  const tags = [
    '<title>' + escape(title) + '</title>',
    base === preview ? '<meta name="robots" content="noindex, nofollow">' :
      '<meta name="robots" content="index, follow, max-image-preview:large">',
    ...(base === preview ? [] : ['<link rel="canonical" href="' + escape(base) + '">'])
  ];
  for (const [key, value] of Object.entries(fields)) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    tags.push('<meta ' + attr + '="' + key + '" content="' + escape(value) + '">');
  }
  const json = JSON.stringify(schema, null, 2).replaceAll('<', '\\u003c').replaceAll('\n', '\n  ');
  tags.push('<script type="application/ld+json">\n  ' + json + '\n  </script>');
  return tags.join('\n  ');
}

const mode = process.argv[2];
if (mode && !['--check', '--preview'].includes(mode)) throw Error('Unknown build option.');
const base = mode ? preview : productionURL(process.env.SITE_URL);
const index = join(root, 'index.html');
const source = readFileSync(index, 'utf8');
const timetable = storeHours();
const block = /<!-- SEO generated by build\.mjs -->[\s\S]*?<!-- \/SEO -->/g;
if (source.match(block)?.length !== 1) throw Error('Expected one SEO block in index.html');
const html = source.replace(block, () => '<!-- SEO generated by build.mjs -->\n  ' + metadata(base, timetable) + '\n  <!-- /SEO -->');

if (mode === '--check') {
  if (html !== source) throw Error('Run node build.mjs --preview to refresh the metadata.');
} else if (mode === '--preview') {
  if (html !== source) writeFileSync(index, html);
} else {
  if (html.includes('noindex') || html.includes(preview)) throw Error('Preview metadata in production HTML.');
  const out = join(root, '_site');
  mkdirSync(join(out, 'assets'), { recursive: true });
  const styles = readFileSync(join(root, 'styles.css'), 'utf8');
  const assets = new Set((html + styles).match(/assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:jpg|svg|woff2|webp|png)/g));
  for (const file of ['hours.js', 'main.js', 'styles.css', 'assets/cormorant-license.txt', ...assets]) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    copyFileSync(join(root, file), join(out, file));
  }
  const rows = timetable.openingHoursSpecification.map(({ dayOfWeek, opens, closes }) => {
    const label = dayOfWeek.length === 1 ? dayOfWeek[0] : dayOfWeek[0] + ' – ' + dayOfWeek.at(-1);
    return '<p>' + label + '<br>' + (opens === closes ? 'Closed' : opens + ' – ' + closes) + '</p>';
  });
  const page = html.replace(/(<div id="weekly-hours">)[\s\S]*?(<\/div>)/, '$1' + rows.join('') + '$2');
  if (page === html) throw Error('Missing weekly hours element.');
  writeFileSync(join(out, 'index.html'), page);
  writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + base + 'sitemap.xml\n');
  writeFileSync(join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + base + '</loc></url>\n</urlset>\n');
}
console.log((mode || '_site') + ' ready for ' + base);
