// Run node build.mjs --preview for GitHub Pages. Set SITE_URL for a production build.
import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import hours from './hours.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const preview = 'https://gevorg1990.github.io/salvi-chocolate/';
const name = 'Salvi Chocolate';
const title = 'Salvi Chocolate | Chocolate Shop & Gifts in Montrose, CA';
const description =
  'Explore filled chocolates and gifts for Christmas, baby showers and Thanksgiving at Salvi Chocolate. Visit us at 3824 Ocean View Blvd in Montrose, CA.';
const imageAlt = 'Chocolate pouring over a pistachio and fruit center.';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function productionURL(value) {
  if (!value) throw Error('Set SITE_URL to the final HTTPS origin or use --preview.');
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.pathname !== '/' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.hostname.includes('.') ||
    url.hostname.endsWith('.github.io') ||
    url.hostname === '127.0.0.1' ||
    url.origin + '/' !== url.href
  ) {
    throw Error('SITE_URL must be the HTTPS root of the production domain.');
  }
  return url.href;
}

function schedule(pair) {
  if (pair === null) {
    return { '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00' };
  }
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !pair.every((time) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
    pair[0] >= pair[1]
  ) {
    throw Error('Invalid opening hours in hours.js');
  }
  return { '@type': 'OpeningHoursSpecification', opens: pair[0], closes: pair[1] };
}

function storeHours() {
  const weekly = [];
  for (const day of days) {
    const spec = schedule(hours.weekly[day]);
    const previous = weekly.at(-1);
    if (previous && previous.opens === spec.opens && previous.closes === spec.closes) {
      previous.dayOfWeek.push(day);
    } else {
      weekly.push({ ...spec, dayOfWeek: [day] });
    }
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
    '@type': 'Store',
    '@id': base + '#store',
    name,
    url: base,
    description,
    image: [
      image,
      base + 'assets/pistachio-fruit.jpg',
      base + 'assets/gifts/wooden-sleigh.webp',
      base + 'assets/gifts/balloons.webp',
      base + 'assets/gifts/harvest-goose.webp',
    ],
    logo: base + 'assets/salvi.svg',
    telephone: '+17472991916',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '3824 Ocean View Blvd',
      addressLocality: 'Montrose',
      addressRegion: 'CA',
      postalCode: '91020',
      addressCountry: 'US',
    },
    sameAs: [
      'https://www.instagram.com/salvi_chocolate/',
      'https://www.facebook.com/p/Salvi-61597473710032/',
    ],
    ...timetable,
  };

  const site = {
    '@type': 'WebSite',
    '@id': base + '#website',
    name,
    url: base,
    inLanguage: 'en-US',
    publisher: { '@id': shop['@id'] },
  };
  const schema = { '@context': 'https://schema.org', '@graph': [site, shop] };
  const escape = (text) =>
    text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

  const fields = {
    description,
    'og:type': 'website',
    'og:locale': 'en_US',
    'og:site_name': name,
    'og:title': title,
    'og:description': description,
    'og:url': base,
    'og:image': image,
    'og:image:type': 'image/jpeg',
    'og:image:width': '1088',
    'og:image:height': '1088',
    'og:image:alt': imageAlt,
    'twitter:card': 'summary',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': imageAlt,
  };

  const tags = [
    '<title>' + escape(title) + '</title>',
    base === preview
      ? '<meta name="robots" content="noindex, nofollow">'
      : '<meta name="robots" content="index, follow, max-image-preview:large">',
  ];
  if (base !== preview) {
    tags.push(`<link rel="canonical" href="${escape(base)}">`);
  }

  for (const [key, value] of Object.entries(fields)) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    tags.push(`<meta ${attr}="${key}" content="${escape(value)}">`);
  }

  const json = JSON.stringify(schema, null, 2).replaceAll('<', '\\u003c').replaceAll('\n', '\n  ');
  tags.push('<script type="application/ld+json">\n  ' + json + '\n  </script>');
  return tags.join('\n  ');
}

function renderMetadata(source, base, timetable) {
  const block = /<!-- SEO generated by build\.mjs -->[\s\S]*?<!-- \/SEO -->/g;
  if (source.match(block)?.length !== 1) {
    throw Error('Expected one SEO block in index.html');
  }

  return source.replace(block, () =>
    ['<!-- SEO generated by build.mjs -->', metadata(base, timetable), '<!-- /SEO -->'].join(
      '\n  ',
    ),
  );
}

function copySiteFiles(output, html) {
  const styles = readFileSync(join(root, 'styles.css'), 'utf8');
  const assetPath = /assets\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|svg|woff2|webp|png)/g;
  const assets = new Set((html + styles).match(assetPath));
  const files = ['favicon.ico', 'hours.js', 'main.js', 'styles.css', 'assets/cormorant-license.txt', ...assets];

  for (const file of files) {
    const destination = join(output, file);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(root, file), destination);
  }
}

// Include regular hours in production HTML for visitors without JavaScript.
function renderWeeklyHours(html, timetable) {
  const container = /(<div id="weekly-hours">)[\s\S]*?(<\/div>)/;
  if (!container.test(html)) throw Error('Missing weekly hours element.');

  const rows = timetable.openingHoursSpecification.map(({ dayOfWeek, opens, closes }) => {
    const first = dayOfWeek[0];
    const label = dayOfWeek.length === 1 ? first : `${first} – ${dayOfWeek.at(-1)}`;
    const hours = opens === closes ? 'Closed' : `${opens} – ${closes}`;
    return `<p>${label}<br>${hours}</p>`;
  });

  return html.replace(container, `$1${rows.join('')}$2`);
}

function writeProductionSite(html, base, timetable) {
  if (html.includes('noindex') || html.includes(preview)) {
    throw Error('Preview metadata in production HTML.');
  }

  const output = join(root, '_site');
  const page = renderWeeklyHours(html, timetable);
  const robots = `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`;
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${base}</loc></url>
</urlset>
`;

  copySiteFiles(output, html);
  writeFileSync(join(output, 'index.html'), page);
  writeFileSync(join(output, 'robots.txt'), robots);
  writeFileSync(join(output, 'sitemap.xml'), sitemap);
}

function build(mode) {
  if (mode && !['--check', '--preview'].includes(mode)) throw Error('Unknown build option.');

  const base = mode ? preview : productionURL(process.env.SITE_URL);
  const index = join(root, 'index.html');
  const source = readFileSync(index, 'utf8');
  const timetable = storeHours();
  const html = renderMetadata(source, base, timetable);

  if (mode === '--check') {
    if (html !== source) throw Error('Run node build.mjs --preview to refresh the metadata.');
  } else if (mode === '--preview') {
    if (html !== source) writeFileSync(index, html);
  } else {
    writeProductionSite(html, base, timetable);
  }

  console.log(`${mode || '_site'} ready for ${base}`);
}

build(process.argv[2]);
