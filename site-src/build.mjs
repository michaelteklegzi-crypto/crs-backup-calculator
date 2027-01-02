// Builds the static company site into public/. Run: npm run site (also runs in npm run build).
// Edit the words in site-src/content/*.json; page layouts are below.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateSystemSize } from '../src/utils/logic.js';
import { PRESETS } from '../src/data/presets.js';

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, '..', 'public');
const content = (name) => JSON.parse(readFileSync(join(here, 'content', `${name}.json`), 'utf8'));
const company = content('company');
const solutions = content('solutions');
const faqs = content('faqs');
const clients = content('clients');
const photos = content('photos');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tel = (p) => `tel:${p.replace(/\s/g, '')}`;
const mapUrl = `https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(company.mapCode)}`;
const json = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

const PATHS = {
  battery: '<rect x="7" y="6" width="18" height="22" rx="2"/><path d="M13 3h6v3h-6zM17 11l-4 7h5l-3 6"/>',
  panel: '<path d="M5 22 9 8h18l-4 14z"/><path d="M7 15h18M15 8l-3 14M21 8l-3 14M15 22v5M10 27h11"/>',
  grid: '<path d="M9 28 14.500 4h3L23 28M6 11h20M11 20h10M12.500 12 21 20M19.500 12 11 20M6 11v3M26 11v3"/>',
  drop: '<path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z"/><path d="M12 20a4 4 0 0 0 4 4"/>',
  leaf: '<path d="M16 28V14M16 18c-6 0-9-4-9-9 6 0 9 3 9 9zM16 15c0-6 3-9 9-9 0 5-3 9-9 9z"/><path d="M8 28h16"/>',
  sun: '<circle cx="16" cy="16" r="5.5"/><path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.500 7.500l2.100 2.100M22.400 22.400l2.100 2.100M24.500 7.500l-2.100 2.100M9.600 22.400l-2.100 2.100"/>',
  inverter: '<rect x="5" y="5" width="22" height="22" rx="2"/><path d="M9 11h6M9 14h6M17 22c1.500-4 3-4 4 0M13 22c1.500 4 3 4 4 0"/>',
  home: '<path d="M4 16 16 6l12 10M7 14v13h18V14M13 27v-7h6v7"/>',
  shop: '<path d="M5 13 7 6h18l2 7M5 13c0 4 5.500 4 5.500 0 0 4 5.500 4 5.500 0 0 4 5.500 4 5.500 0 0 4 5.500 4 5.500 0M7 17v10h18V17M13 27v-6h6v6"/>',
  clinic: '<path d="M6 27V9h20v18zM16 13v8M12 17h8M12 9V5h8v4"/>',
  pump: '<path d="M6 27h20M9 27V15h10v12M19 18h4a3 3 0 0 0 3-3v-2M14 15V9M10 9h8M12 20h4"/>',
  cow: '<path d="M9 11c-3 0-4-2-4-4 2 0 4 1 5 2h12c1-1 3-2 5-2 0 2-1 4-4 4l-2 10c-.5 3-2 5-5 5s-4.500-2-5-5zM13 21h6M13 15v.1M19 15v.1"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${PATHS[name]}</svg>`;

// Each photo is saved at two widths; the browser picks the one that suits the screen
const photo = (key, sizes, attrs = 'loading="lazy"') => {
  const { file, alt, widths: [small, large] = [800, 1600], height = 1067, focus } = photos[key];
  const src = (w) => `/site/img/photos/${file}-${w}.webp`;
  return `<img src="${src(large)}" srcset="${src(small)} ${small}w, ${src(large)} ${large}w" sizes="${sizes}" alt="${esc(alt)}" width="${large}" height="${height}"${focus ? ` style="object-position:${focus}"` : ''} ${attrs}>`;
};

const NAV = [['/solutions', 'Solutions'], ['/backup-system', 'Backup system'], ['/partners', 'Partners'], ['/about', 'About'], ['/contact', 'Contact']];

function page({ path, title, desc, body, schema, noindex }) {
  const url = company.url + path;
  const current = (href) => (path === href || path.startsWith(`${href}/`) ? ' aria-current="page"' : '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${company.url}/site/img/share.jpg">
<meta name="twitter:card" content="summary_large_image">`}
<meta name="theme-color" content="#10262b">
<link rel="icon" href="/images/crs-mark.svg" type="image/svg+xml">
<link rel="icon" href="/images/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
<link rel="preload" href="/site/fonts/archivo-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/site.css">
${schema ? `<script type="application/ld+json">${json(schema)}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="/" aria-label="${company.name}, home"><img src="/images/crs-logo.svg" alt="CRS" width="99" height="36"><span>Climate Resilient<br>Solutions</span></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Main">
      ${NAV.map(([href, label]) => `<a href="${href}"${current(href)}>${label}</a>`).join('\n      ')}
      <a class="btn btn-primary" href="/calculator">Size your system</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap foot-grid">
    <div>
      <img src="/images/crs-logo-white.svg" alt="CRS" width="110" height="40" loading="lazy">
      <p>${company.name}<br>${company.city}</p>
    </div>
    <nav aria-label="Solutions"><h2>Solutions</h2>${solutions.map((s) => `<a href="/solutions/${s.slug}">${s.name}</a>`).join('')}</nav>
    <nav aria-label="Company"><h2>Company</h2><a href="/backup-system">All-in-One system</a><a href="/calculator">Backup calculator</a><a href="/partners">Partners</a><a href="/about">About</a><a href="/faqs">FAQs</a></nav>
    <div><h2>Contact</h2><a href="mailto:${company.email}">${company.email}</a>${company.phones.map((p) => `<a href="${tel(p)}">${p}</a>`).join('')}</div>
  </div>
  <div class="wrap legal">&copy; ${new Date().getUTCFullYear()} ${company.name}</div>
</footer>
<script src="/site/site.js" defer></script>
</body>
</html>
`;
}

const closing = (title, primary = ['/contact', 'Request a quote'], ghost = ['/calculator', 'Try the calculator']) => `<section class="closing">
  <div class="wrap">
    <h2>${title}</h2>
    <div class="actions"><a class="btn btn-light" href="${primary[0]}">${primary[1]}</a><a class="btn btn-outline" href="${ghost[0]}">${ghost[1]}</a></div>
  </div>
</section>`;

const head = (title, intro, extra = '', pic = '') => `<div class="page-head${pic && ' has-photo'}"><div class="wrap"><h1>${title}</h1><p>${intro}</p>${extra}</div>${pic && photo(pic, '(max-width: 760px) 100vw, 50vw', 'fetchpriority="high"')}</div>`;

const steps = `<ol class="steps">
  <li><h3>Understand your site</h3><p>Your appliances, outage pattern and location, measured on site where needed.</p></li>
  <li><h3>Design the system</h3><p>Battery, inverter and solar sized to your needs, with a clear price and savings estimate.</p></li>
  <li><h3>Install</h3><p>Our team installs and commissions the system, then shows you how to use it.</p></li>
  <li><h3>Support</h3><p>Technical help after installation, including remote troubleshooting through the app.</p></li>
</ol>`;

const clientStrip = `<section class="clients"><div class="wrap">
  <h2>Our clients</h2>
  <ul>${clients.map((c) => `<li><img src="/site/img/clients/${c.logo}" alt="${c.showName ? '' : esc(c.name)}" width="${c.width}" height="${c.height}">${c.showName ? `<span>${esc(c.name)}</span>` : ''}</li>`).join('')}</ul>
</div></section>`;

const COMPARE = [
  ['Switches in 10 ms or less', 'Yes', 'No'],
  ['Inverter and battery in one closed cabinet', 'Yes', 'No'],
  ['App monitoring and alerts', 'Yes', 'Limited or manual'],
  ['Generator auto-start', 'Yes', 'No'],
  ['Wide solar input, 150–850 V', 'Yes', 'Limited'],
  ['Grade A LFP cells only', 'Yes', 'No, often mixed or reused'],
];
const compareTable = `<table class="compare">
  <thead><tr><th scope="col">Feature</th><th scope="col">CRS All-in-One</th><th scope="col">Traditional backup</th></tr></thead>
  <tbody>${COMPARE.map(([f, a, b]) => `<tr><th scope="row">${f}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody>
</table>`;

// Home page estimator: real results from the calculator's own sizing engine
const HOURS = [2, 4, 8, 12];
const estimate = (kind) => PRESETS[kind].map((p) => ({
  label: p.label,
  loads: p.loads.map((l) => l.name.replace(/ \((Pack|Small|Large)\)/, '')),
  sizes: HOURS.map((h) => {
    const { recommended: r } = calculateSystemSize(p.loads, h);
    return [r.batteryKwh, r.inverterKw, r.pvKw];
  }),
}));
const ESTIMATES = [['Homes', estimate('residential')], ['Businesses', estimate('sme')]];
const START = [0, 3, 1]; // 3-bedroom villa, 4 hours
const first = ESTIMATES[START[0]][1][START[1]];
const estimator = `<section class="estimator" id="estimate">
  <div class="wrap">
    <div class="est-ask">
      <h2>What would it take to keep your building on?</h2>
      <div class="field"><label for="est-building">Your building</label>
        <select id="est-building">${ESTIMATES.map(([group, list], g) => `<optgroup label="${group}">${list.map((p, i) => `<option value="${g}-${i}"${g === START[0] && i === START[1] ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</optgroup>`).join('')}</select></div>
      <fieldset><legend>Each outage lasts about</legend><div class="pills">${HOURS.map((h, i) => `<label><input type="radio" name="est-hours" value="${i}"${i === START[2] ? ' checked' : ''}><span>${h} hours</span></label>`).join('')}</div></fieldset>
    </div>
    <div class="est-answer" aria-live="polite">
      <dl>
        <div><dt>Battery</dt><dd><b id="est-battery">${first.sizes[START[2]][0]}</b> kWh</dd></div>
        <div><dt>Inverter</dt><dd><b id="est-inverter">${first.sizes[START[2]][1]}</b> kW</dd></div>
        <div><dt>Solar</dt><dd><b id="est-solar">${first.sizes[START[2]][2]}</b> kWp</dd></div>
      </dl>
      <p>Keeps on: <span id="est-loads">${esc(first.loads.join(', '))}</span></p>
      <a class="btn btn-primary" href="/calculator">Adjust it and see the price</a>
      <p class="small">A typical building of this type, sized by the CRS calculator with average Ethiopian sunshine. Your site will differ.</p>
    </div>
  </div>
  <script type="application/json" id="est-data">${json(ESTIMATES.map(([, list]) => list))}</script>
</section>`;

// The home page leads with power backup; solar pumps are on the Solutions page only
const homeSolutions = solutions.filter((s) => s.slug !== 'solar-pumps');
const home = `<div class="hero">
  <svg class="land" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path fill="#b7cfcd" d="M0 420V236l70-14 34-58 96-4 22 44 92 16 40-88 30-22 118 4 26 72 78 30 84-10 32-92 60-26 92 8 30 84 96 34 62-16 26-62 104-6 28 54 110 20 110-22v246z"/>
    <path fill="#86aaaa" d="M0 420V298l110-20 42-52 128-2 34 58 130 22 126-30 26-58 46-18 132 6 24 62 120 26 138-22 38-66 150 2 34 54 162 30v130z"/>
    <path fill="#47767a" d="M0 420v-62c160-30 260-34 420-10s300 26 470-4 380-20 550 12v64z"/>
    <path fill="#10262b" d="M0 420v-26c240-30 520-30 760-14s460 12 680-4v44z"/>
  </svg>
  <div class="wrap hero-body">
    <div class="hero-copy">
      <h1>Power that stays on when the grid goes off</h1>
      <p class="lede">Solar and battery systems for Ethiopian homes, businesses and farms. Sized to your building and installed by CRS.</p>
      <div class="actions"><a class="btn btn-primary" href="/contact">Request a quote</a><a class="btn btn-ghost" href="#estimate">See what you need</a></div>
    </div>
    <div class="hero-sky">
      <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <path id="sun-arc" class="arc" d="M20 518 C 20 20, 580 20, 580 518"/>
        <path id="sun-done" class="arc-done" d="M20 518 C 20 20, 580 20, 580 518" style="stroke-dasharray:0 2000"/>
        <g id="sun" transform="translate(190 180)"><circle class="sun-glow" r="34"/><circle class="sun-core" r="19"/></g>
      </svg>
      <p id="sun-time" class="sun-time"></p>
      <img src="/site/img/battery-unit.webp" alt="The CRS All-in-One backup power cabinet" width="520" height="780" fetchpriority="high">
    </div>
  </div>
</div>
${estimator}
${clientStrip}

<section>
  <div class="wrap product">
    <div class="product-photo"><img src="/site/img/battery-unit-front.webp" alt="CRS All-in-One unit seen from the front, with its display panel" width="380" height="745" loading="lazy"></div>
    <div>
      <h2>Inverter, battery and controls in one cabinet</h2>
      <p class="lede">The CRS All-in-One arrives assembled and factory-tested. There is no wiring between inverter and battery to do on site.</p>
      <dl class="facts">
        <div><dt>to switch sources</dt><dd>≤10 ms</dd></div>
        <div><dt>battery, expandable</dt><dd>5–60 kWh</dd></div>
        <div><dt>battery warranty</dt><dd>10 years</dd></div>
        <div><dt>system warranty</dt><dd>5 years</dd></div>
      </dl>
      <a class="more" href="/backup-system">See the full specification</a>
    </div>
  </div>
</section>

<section class="band-mist">
  <div class="wrap">
    <h2>What we install</h2>
    <div class="cards">${homeSolutions.map((s, i) => `<a class="card" href="/solutions/${s.slug}">${photo(s.slug, i ? '(max-width: 760px) 100vw, 400px' : '(max-width: 760px) 100vw, 760px')}<div><h3>${s.name}</h3><p>${s.short}</p><p class="who">${s.who}</p></div></a>`).join('')}</div>
    <p class="note"><a class="more" href="/solutions">See all solutions</a></p>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>From first call to power on</h2>
    ${steps}
  </div>
</section>

<section class="photo-band">
  ${photo('home-band', '100vw')}
  <div class="wrap"><div class="photo-card">
    <h2>Working beyond the grid?</h2>
    <p>We design mini-grids, health facility power and school power with NGOs, public bodies and communities.</p>
    <a class="more" href="/partners">Partner with CRS</a>
  </div></div>
</section>
${closing('Tell us what has to stay on')}`;

const solutionsPage = `${head('Solutions', 'Five ways we bring clean, reliable power to homes, businesses and farms across Ethiopia.')}
<section><div class="wrap sol-list">${solutions.map((s) => `<article>
  ${photo(s.slug, '(max-width: 760px) 100vw, 560px')}
  <div><h2><a href="/solutions/${s.slug}">${s.name}</a></h2><p class="lede">${s.short}</p><p class="who">${s.who}</p><ul>${s.cases.map(([t]) => `<li>${t}</li>`).join('')}</ul></div>
</article>`).join('')}</div></section>
${closing('Not sure which one fits?', ['/contact', 'Ask our team'])}`;

const pumpRange = `<section><div class="wrap">
  <h2>Pumps from LORENTZ</h2>
  <p class="lede">CRS is a partner of LORENTZ, the German maker of solar water pumps.</p>
  <div class="range">${[['pump-submersible', 'Submersible pumps', 'Lowered into a borehole or well.'], ['pump-surface', 'Surface pumps', 'Draw from a river, channel or tank.'], ['pump-controller', 'Controllers', 'Run the pump from the solar panels.']].map(([key, t, d]) => `<div>${photo(key, '(max-width: 560px) 100vw, 380px')}<h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>`;

const solutionPage = (s) => `${head(s.title, s.intro, `<div class="actions"><a class="btn btn-primary" href="/contact?about=${s.slug}">Request a quote</a>${['power-backup', 'solar-panels'].includes(s.slug) ? '<a class="btn btn-ghost" href="/calculator">Size your system</a>' : ''}</div>`, s.slug)}
<section class="band-ink"><div class="wrap"><h2>How it works</h2>
  <ol class="flow">${s.flow.map(([i, t, d]) => `<li>${icon(i)}<h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>
</div></section>
${s.slug === 'solar-pumps' ? pumpRange : ''}
<section${s.slug === 'solar-pumps' ? ' class="band-mist"' : ''}><div class="wrap split">
  <div><h2>Where it fits</h2><dl class="cases">${s.cases.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></div>
  <div><h2>What’s included</h2><ul class="ticks">${s.included.map((i) => `<li>${i}</li>`).join('')}</ul>
  ${s.slug === 'power-backup' ? '<p><a class="more" href="/backup-system">See the All-in-One system</a></p>' : ''}</div>
</div></section>
<section${s.slug === 'solar-pumps' ? '' : ' class="band-mist"'}><div class="wrap"><h2>Other solutions</h2><div class="others">${solutions.filter((o) => o !== s).map((o) => `<a href="/solutions/${o.slug}">${icon(o.icon)}<span>${o.name}</span></a>`).join('')}</div></div></section>
${closing('Tell us about your site', [`/contact?about=${s.slug}`, 'Request a quote'], ['/faqs', 'Read the FAQs'])}`;

const SPECS = [
  ['Inverter', [['Rated output', '10 kW, three-phase, 400 V'], ['Overload', '150% load for 10 seconds'], ['Solar input', 'Up to 13 kW'], ['Solar voltage', '150–850 V, tracking from 200–800 V'], ['Solar inputs', '2 independent MPPT channels, up to 26 A each'], ['Grid input range', '170–280 V'], ['Switching time', '10 ms or less'], ['Generator', 'Dedicated port with auto-start']]],
  ['Battery', [['Chemistry', 'Lithium iron phosphate (LFP), Grade A cells'], ['Capacity', '5 to 60 kWh'], ['Cycle life', '8,000+ cycles at 80% depth of discharge'], ['Protection', 'Active BMS: over-charge, over-discharge, over-current and temperature']]],
  ['Cabinet and app', [['Construction', 'Powder-coated steel, fully enclosed'], ['Cooling', 'Active, triggered by temperature'], ['Display', 'LED indicators and LCD touch screen'], ['Monitoring', 'iOS, Android and web, through Solarman']]],
  ['Warranty and support', [['System', '5-year full warranty, inverter and integrated system'], ['Battery', '10-year performance warranty, at least 70% state of health'], ['Support', '24/7 technical assistance and remote troubleshooting'], ['Maintenance', 'Optional annual plan']]],
];
const product = `<div class="page-head product-head"><div class="wrap">
  <div><h1>The CRS All-in-One backup system</h1><p>A 10 kW hybrid inverter, lithium battery and smart controls in one closed cabinet, for homes, businesses and institutions.</p>
  <div class="actions"><a class="btn btn-primary" href="/contact?about=power-backup">Request a quote</a><a class="btn btn-ghost" href="/calculator">Size your system</a></div></div>
  <img src="/site/img/battery-unit.webp" alt="CRS All-in-One unit, angled to show its ventilation and battery modules" width="520" height="780">
</div></div>
<section><div class="wrap"><h2>Compared with a traditional backup</h2>${compareTable}</div></section>
<section class="band-mist"><div class="wrap"><h2>Specification</h2><div class="specs">${SPECS.map(([t, rows]) => `<div><h3>${t}</h3><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`).join('')}</div><p class="note">The 5-year and 10-year warranties apply to the All-in-One system only.</p></div></section>
<section><div class="wrap split"><div><h2>Need a different size?</h2><p>Units of 5, 15 and 20 kW are also in the range. Smaller homes often need only 5 kW, and the calculator will tell you which fits.</p></div>
<div><h2>Options</h2><ul class="ticks"><li>Outdoor cabinet (IP65)</li><li>Rooftop solar, DC or AC coupled</li><li>Automatic transfer switch</li><li>EV charger</li><li>Extended 24/7 cloud support</li></ul></div></div></section>
${closing('Get a price for your building')}`;

const partners = `${head('Partner with CRS', 'Clean power for rural clinics, schools and farms takes funders, public bodies and installers working together. We bring the design, equipment and installation.', '<div class="actions"><a class="btn btn-primary" href="/contact?about=partnership">Start a conversation</a></div>', 'partners')}
<section><div class="wrap">
  <h2>Projects we want to build together</h2>
  <div class="ledger">${[['clinic', 'Health facilities', 'Dependable power for lighting, refrigeration and medical equipment at rural health posts.', 'off-grid'], ['home', 'Schools', 'Power for lighting, computers and digital lessons, without diesel.', 'off-grid'], ['grid', 'Village mini-grids', 'A shared solar and battery supply for homes, businesses and local services.', 'off-grid'], ['drop', 'Irrigation', 'Solar pumping for smallholders and whole irrigation schemes.', 'solar-pumps'], ['leaf', 'Livestock feed', 'Hydroponic fodder units for arid and semi-arid regions.', 'hydroponic-fodder']].map(([i, t, d, s]) => `<a class="row row-3" href="/solutions/${s}">${icon(i)}<h3>${t}</h3><p>${d}</p></a>`).join('')}</div>
</div></section>
<section class="band-ink"><div class="wrap split">
  <div><h2>Funders and public bodies</h2><p>Bring us a site, a district or a programme goal. We assess the demand, design the system with the community that will use it, and install it.</p><p><a class="more" href="/contact?about=partnership">Discuss a project</a></p></div>
  <div><h2>Installers</h2><p>Use the CRS calculator and field audit tools to measure a site, size a system and produce a quote for your customer. CRS approves each installer’s account.</p><p><a class="more" href="/contact?about=installer">Ask about installer access</a></p></div>
</div></section>
${closing('Have a project in mind?', ['/contact?about=partnership', 'Talk to our team'], ['/solutions', 'See all solutions'])}`;

const about = `${head('About CRS', 'Climate Resilient Solutions is a renewable energy company in Addis Ababa, working to bring clean, dependable power to Ethiopia.', '', 'about')}
<section><div class="wrap split">
  <div><h2>Why we exist</h2><p>Unreliable electricity holds back schools, clinics, businesses and farms. Diesel generators fill the gap at a high price, in fuel, noise and emissions.</p><p>We replace that dependence with solar, battery, pumping and hydroponic systems, and we size every one to the site it serves.</p></div>
  <dl class="cases"><dt>Our mission</dt><dd>To provide accessible, sustainable and reliable energy, and bring energy independence and sustainable farming to the communities that need them most.</dd><dt>Our vision</dt><dd>Developing countries reaching their development goals on clean energy, with secure power, productive farms and stable economies.</dd></dl>
</div></section>
<section class="band-ink"><div class="wrap"><h2>What we are working towards</h2><div class="thirds">
  <div><h3>Local manufacturing</h3><p>Developing and deploying renewable energy technology closer to where it is used.</p></div>
  <div><h3>Climate commitment</h3><p>Widening access to renewable energy and cutting carbon emissions.</p></div>
  <div><h3>Jobs and skills</h3><p>Creating work and technical skills that support economic growth.</p></div>
</div></div></section>
${clientStrip}
<section><div class="wrap"><h2>How we work</h2>${steps}</div></section>
${closing('Meet us in Addis Ababa', ['/contact', 'Contact us'], ['/partners', 'Partner with CRS'])}`;

const faqPage = `${head('Questions and answers', 'The things people ask before they choose a system.')}
<section><div class="wrap faq">${faqs.map(([group, items]) => `<div><h2>${group}</h2><div>${items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></div>`).join('')}</div></section>
${closing('Still have a question?', ['/contact', 'Ask our team'])}`;

const contact = `${head('Request a quote', 'Tell us about your site and what has to stay on. We’ll reply with next steps.')}
<section><div class="wrap contact">
  <form id="contact-form" novalidate>
    <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" required autocomplete="name"></div>
    <div class="form-row">
      <div class="field"><label for="f-phone">Phone</label><input id="f-phone" name="phone" type="tel" autocomplete="tel"></div>
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email"></div>
    </div>
    <div class="form-row">
      <div class="field"><label for="f-company">Company (optional)</label><input id="f-company" name="company" autocomplete="organization"></div>
      <div class="field"><label for="f-city">City or town</label><input id="f-city" name="city" autocomplete="address-level2"></div>
    </div>
    <div class="field"><label for="f-interest">Interested in</label><select id="f-interest" name="interest"><option value="">Choose one</option>${solutions.map((s) => `<option data-key="${s.slug}">${s.name}</option>`).join('')}<option data-key="partnership">Partnership or project</option><option data-key="installer">Installer access</option><option>Something else</option></select></div>
    <div class="field"><label for="f-message">What do you need to keep running?</label><textarea id="f-message" name="message"></textarea></div>
    <div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <button class="btn btn-primary" type="submit">Send request</button>
    <p id="form-status" class="form-status" role="status"></p>
  </form>
  <div class="contact-side">
    <h2>Call or write</h2>
    ${company.phones.map((p) => `<a class="phone" href="${tel(p)}">${p}</a>`).join('')}
    <p><a href="mailto:${company.email}">${company.email}</a></p>
    <h2>Visit</h2>
    <p>${company.city}<br><a href="${mapUrl}">Open in Google Maps</a></p>
    <h2>Want a number first?</h2>
    <p>The <a href="/calculator">calculator</a> sizes and prices a system in a few minutes.</p>
  </div>
</div></section>`;

const notFound = `${head('We can’t find that page', 'It may have moved when we rebuilt the site.', '<div class="actions"><a class="btn btn-primary" href="/">Go to the home page</a><a class="btn btn-ghost" href="/contact">Contact us</a></div>')}`;

const brand = company.name;
const PAGES = [
  ['site/index.html', { path: '/', title: `Solar and battery backup power in Ethiopia | ${brand}`, desc: 'Battery backup and solar power for Ethiopian homes, businesses and institutions. Sized to your building and installed by CRS in Addis Ababa.', body: home,
    schema: { '@context': 'https://schema.org', '@type': 'Organization', name: brand, alternateName: company.short, url: company.url, logo: `${company.url}/images/crs-logo-report.png`, email: company.email, telephone: company.phones, address: { '@type': 'PostalAddress', addressLocality: 'Addis Ababa', addressCountry: 'ET' } } }],
  ['site/solutions.html', { path: '/solutions', title: `Solutions | ${brand}`, desc: 'Power backup, solar panels, off-grid mini-grids, solar water pumps and hydroponic fodder systems in Ethiopia.', body: solutionsPage }],
  ...solutions.map((s) => [`site/solutions/${s.slug}.html`, { path: `/solutions/${s.slug}`, title: `${s.name} in Ethiopia | ${brand}`, desc: s.short, body: solutionPage(s) }]),
  ['site/backup-system.html', { path: '/backup-system', title: `All-in-One backup system | ${brand}`, desc: 'A 10 kW three-phase hybrid inverter and 5 to 60 kWh lithium battery in one cabinet. Switches in 10 ms or less, with a 10-year battery warranty.', body: product }],
  ['site/partners.html', { path: '/partners', title: `Partner with us | ${brand}`, desc: 'Work with CRS on mini-grids, health facility and school power, solar irrigation and hydroponic fodder in Ethiopia.', body: partners }],
  ['site/about.html', { path: '/about', title: `About | ${brand}`, desc: 'A renewable energy company in Addis Ababa bringing clean, dependable power to Ethiopian homes, businesses and farms.', body: about }],
  ['site/faqs.html', { path: '/faqs', title: `FAQs | ${brand}`, desc: 'Answers about battery life, backup time, solar panels, solar pumps, prices and working with CRS.', body: faqPage,
    schema: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.flatMap(([, items]) => items).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/href="\//g, `href="${company.url}/`) } })) } }],
  ['site/contact.html', { path: '/contact', title: `Request a quote | ${brand}`, desc: 'Contact Climate Resilient Solutions in Addis Ababa by phone, email or form for a solar or battery backup quote.', body: contact }],
  ['404.html', { path: '/404', title: `Page not found | ${brand}`, desc: 'This page could not be found.', body: notFound, noindex: true }],
];

for (const [file, data] of PAGES) {
  const out = join(PUBLIC, file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page(data));
}
const urls = [...PAGES.filter(([, d]) => !d.noindex).map(([, d]) => d.path), '/calculator'];
writeFileSync(join(PUBLIC, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${company.url}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(PUBLIC, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${company.url}/sitemap.xml\n`);
console.log(`Built ${PAGES.length} pages`);
