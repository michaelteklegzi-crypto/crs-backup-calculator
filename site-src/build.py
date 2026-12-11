"""Builds the static company site into public/site/. Run: python3 site-src/build.py"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public' / 'site'

ICONS = {
  'backup': '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="7" y="6" width="18" height="22" rx="2"/><path d="M13 3h6v3h-6zM17 11l-4 7h5l-3 6"/></svg>',
  'panels': '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 22 9 8h18l-4 14z"/><path d="M7 15h18M13 8l-2 14M20 8l-2 14M15 22v5M10 27h11"/></svg>',
  'offgrid': '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 16 16 6l12 10M7 14v13h18V14"/><path d="M17 15l-3 5h4l-2 4"/></svg>',
  'pumps': '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z"/><path d="M12 20a4 4 0 0 0 4 4"/></svg>',
  'hydro': '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28V14M16 18c-6 0-9-4-9-9 6 0 9 3 9 9zM16 15c0-6 3-9 9-9 0 5-3 9-9 9z"/><path d="M8 28h16"/></svg>',
}

SOLUTIONS = [
  ('backup', 'Power backup', 'Solar and battery systems that replace diesel generators and keep power on through grid outages.', 'Homes, businesses and industrial sites',
   ['Battery storage sized to the hours your outages last', 'Hybrid inverter that switches over automatically when the grid fails',
    'Optional solar panels to recharge the battery and cut your daily bill', 'A grid-charged version for sites without roof space'],
   'Generators are loud, need fuel deliveries and cost more every year. A battery system runs silently, starts instantly and pays back through the fuel it saves.'),
  ('panels', 'Solar panels', 'Photovoltaic panels engineered to turn Ethiopia’s strong sunshine into reliable electricity.', 'Rooftops, compounds and commercial buildings',
   ['Panels sized to your site’s sunshine and daily demand', 'Mounting for roofs and ground installations', 'Connection to your existing supply or a battery system'],
   'Much of Ethiopia receives five to six hours of strong sun a day, so a well-sized array covers a large share of daytime use.'),
  ('offgrid', 'Off-grid and mini-grids', 'Battery energy storage and solar mini-grids that bring electricity to homes, schools and businesses beyond the grid.', 'Remote communities, schools, clinics and farms',
   ['Battery energy storage systems (BESS) for resilient power', 'Solar mini-grids serving several buildings', 'Systems that integrate renewable generation with storage'],
   'Many communities still have no reliable electricity, which holds back education and income. Off-grid systems close that gap without waiting for the grid.'),
  ('pumps', 'Solar water pumps', 'Solar-powered irrigation that gives farmers water in remote and arid areas, with no fuel and no grid connection.', 'Farmers, cooperatives and pastoral communities',
   ['Pumps matched to the water source and the land to be irrigated', 'Solar arrays that run the pump through the day', 'Options for irrigation and drinking water'],
   'Rain-fed farming is exposed to erratic rainfall and drought. Solar pumping makes water available when crops need it.'),
  ('hydro', 'Hydroponic fodder', 'Solar-powered hydroponic systems that grow animal feed without soil, using a fraction of the water of field crops.', 'Livestock keepers in dry areas without grid power',
   ['Controlled growing units for year-round fodder', 'Solar power for lighting, pumps and climate control', 'Soil-free cultivation for crops as well as fodder'],
   'Where pasture fails in the dry season, fresh fodder grown in days keeps livestock healthy and productive.'),
]

def page(title, desc, current, body):
    def link(href, text):
        cur = ' aria-current="page"' if current == href else ''
        return f'<a href="{href}"{cur}>{text}</a>'
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="/site/img/battery-unit.webp">
<link rel="icon" href="/site/img/crs-logo.webp">
<link rel="preload" href="/site/fonts/archivo-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/site.css">
</head>
<body>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Climate Resilient Solutions home"><img src="/site/img/crs-logo.webp" alt="CRS, Climate Resilient Solutions" width="62" height="44"></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Main">
      {link('/', 'Home')}
      {link('/solutions', 'Solutions')}
      {link('/about', 'About and contact')}
      <a class="btn btn-primary" href="/calculator">Backup calculator</a>
    </nav>
  </div>
</header>
<main>
{body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <div>
      <div class="foot-brand">Climate Resilient Solutions</div>
      <div>Renewable energy for Ethiopia</div>
      <div><a href="mailto:info@crs-worldwide.com">info@crs-worldwide.com</a></div>
    </div>
    <nav aria-label="Footer">
      <a href="/solutions">Solutions</a><a href="/calculator">Backup calculator</a><a href="/about">About</a><a href="/about#contact">Contact</a>
    </nav>
    <div>&copy; 2026 Climate Resilient Solutions</div>
  </div>
</footer>
<script src="/site/site.js" defer></script>
</body>
</html>
'''

def sky():
    return '''<div class="hero-sky">
      <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <path id="sun-arc" class="arc" d="M20 518 C 20 20, 580 20, 580 518"/>
        <path id="sun-done" class="arc-done" d="M20 518 C 20 20, 580 20, 580 518" style="stroke-dasharray:0 2000"/>
        <text class="tick-label" x="34" y="506" text-anchor="start">06:00</text>
        <text class="tick-label" x="566" y="506" text-anchor="end">18:00</text>
        <g id="sun" transform="translate(20 518)"><circle class="sun-glow" r="26"/><circle class="sun-core" r="13"/></g>
      </svg>
      <img src="/site/img/battery-unit.webp" alt="CRS battery storage unit" width="260" height="390">
    </div>'''

home = f'''<div class="hero">
  <div class="wrap hero-body">
    <div class="hero-copy">
      <p id="sun-time" class="sun-time"></p>
      <h1>Powering a greener tomorrow</h1>
      <p class="lede">Solar and battery systems for Ethiopian homes, businesses and farms. Clean power that keeps running when the grid doesn\u2019t.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/calculator">Size your backup system</a>
        <a class="btn btn-ghost" href="/about#contact">Talk to our team</a>
      </div>
    </div>
    {sky()}
  </div>
</div>

<section class="band-mist">
  <div class="wrap intro">
    <h2>Reliable power changes what a community can do</h2>
    <div>
      <p>Many Ethiopian communities still lack reliable electricity, and that holds back education and economic growth. We set out to change it.</p>
      <p style="font-size:1.0625rem;color:var(--body)">Climate Resilient Solutions supplies and installs photovoltaic panels, battery storage, solar irrigation pumps and hydroponic farming systems: practical renewable technology, sized for each site.</p>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>What we install</h2>
    <div class="ledger">
      {''.join(f'<a class="row" href="/solutions#{k}">{ICONS[k]}<h3>{n}</h3><p>{d}</p><p class="who">{w}</p></a>' for k, n, d, w, *_ in SOLUTIONS)}
    </div>
  </div>
</section>

<section class="band-ink">
  <div class="wrap calc">
    <div>
      <h2>How much backup do you need?</h2>
      <p>Our online calculator designs a system for your building in a few minutes.</p>
      <ul>
        <li>Pick the appliances that must keep running</li>
        <li>Set how long your outages usually last</li>
        <li>Choose your location for local sunshine data</li>
        <li>See the battery, inverter and solar sizes, the price, and the savings against a diesel generator</li>
      </ul>
      <a class="btn btn-primary" href="/calculator">Open the calculator</a>
    </div>
    <div class="calc-photo"><img src="/site/img/addis-dusk.webp" alt="Addis Ababa skyline at dusk with solar panels on rooftops" width="640" height="640" loading="lazy"></div>
  </div>
</section>

<section>
  <div class="wrap intro">
    <h2>Our sustainability commitment</h2>
    <p>We aim to put Ethiopia at the front of the shift to renewable energy: replacing diesel with solar, bringing power to places the grid hasn’t reached, and helping farms stay productive through dry seasons.</p>
  </div>
</section>

<section class="band-mist closing">
  <div class="wrap">
    <h2>Empower your business with renewable energy</h2>
    <div class="hero-actions" style="margin:0">
      <a class="btn btn-primary" href="/about#contact">Talk to our team</a>
      <a class="btn btn-ghost" href="/solutions">See all solutions</a>
    </div>
  </div>
</section>'''

def solution_block(k, n, d, w, items, why):
    lis = ''.join(f'<li>{i}</li>' for i in items)
    return f'''<article class="solution wrap" id="{k}">
  <div>{ICONS[k]}<h2>{n}</h2><p>{d}</p></div>
  <div>
    <p>{why}</p>
    <dl class="meta"><dt>Who it’s for</dt><dd>{w}</dd><dt>What’s included</dt><dd><ul style="margin:.3rem 0 0;padding-left:1.2rem">{lis}</ul></dd></dl>
    <p style="margin-top:1.5rem"><a href="/about#contact">Ask about {n.lower()}</a></p>
  </div>
</article>'''

solutions = f'''<div class="page-head"><div class="wrap">
  <h1>Solutions</h1>
  <p>Five ways we bring clean, reliable power to homes, businesses and farms across Ethiopia.</p>
  <nav class="jump" aria-label="Solutions on this page">{''.join(f'<a href="#{k}">{n}</a>' for k, n, *_ in SOLUTIONS)}</nav>
</div></div>
{''.join(solution_block(*s) for s in SOLUTIONS)}
<section class="band-mist closing">
  <div class="wrap">
    <h2>Not sure what you need?</h2>
    <div class="hero-actions" style="margin:0">
      <a class="btn btn-primary" href="/calculator">Try the backup calculator</a>
      <a class="btn btn-ghost" href="/about#contact">Talk to our team</a>
    </div>
  </div>
</section>'''

interests = ''.join(f'<option>{n}</option>' for _, n, *_ in SOLUTIONS)
about = f'''<div class="page-head"><div class="wrap">
  <h1>About CRS</h1>
  <p>Climate Resilient Solutions is a renewable energy company working to bring clean, dependable power to Ethiopia.</p>
</div></div>

<section>
  <div class="wrap split">
    <div>
      <h2>Why we exist</h2>
      <p>Unreliable electricity limits schools, clinics, businesses and farms. Diesel generators fill the gap at a high price, in fuel, noise and emissions.</p>
      <p>We design and install solar, battery, pumping and hydroponic systems that replace that dependence with clean energy, and we size every system to the site it serves.</p>
    </div>
    <div>
      <h2>How we work</h2>
      <ol class="steps">
        <li><div><strong>Understand your site</strong>Your loads, outage pattern and location, measured on site where needed.</div></li>
        <li><div><strong>Design the system</strong>Battery, inverter and solar sized to your needs, with a clear price and savings estimate.</div></li>
        <li><div><strong>Install</strong>Our team installs and commissions the system.</div></li>
        <li><div><strong>Support</strong>We stay available for maintenance and questions after installation.</div></li>
      </ol>
    </div>
  </div>
</section>

<section class="band-mist" id="contact" style="scroll-margin-top:72px">
  <div class="wrap split">
    <div>
      <h2>Contact us</h2>
      <p>Tell us about your site and what you need to keep running. We’ll get back to you with next steps.</p>
      <ul class="contact-lines">
        <li>Email: <a href="mailto:info@crs-worldwide.com">info@crs-worldwide.com</a></li>
        <!-- PHONE: add the office phone number here, e.g. <li>Phone: <a href="tel:+251...">+251 ...</a></li> -->
        <!-- ADDRESS: add the office address here, e.g. <li>Office: Bole, Addis Ababa, Ethiopia</li> -->
      </ul>
      <p>Want a quick estimate first? <a href="/calculator">Try the backup calculator</a>.</p>
    </div>
    <div class="contact-card">
      <form id="contact-form" novalidate>
        <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" required autocomplete="name"></div>
        <div class="form-row">
          <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email"></div>
          <div class="field"><label for="f-phone">Phone</label><input id="f-phone" name="phone" type="tel" autocomplete="tel"></div>
        </div>
        <div class="form-row">
          <div class="field"><label for="f-company">Company (optional)</label><input id="f-company" name="company" autocomplete="organization"></div>
          <div class="field"><label for="f-city">City or town</label><input id="f-city" name="city" autocomplete="address-level2"></div>
        </div>
        <div class="field"><label for="f-interest">Interested in</label><select id="f-interest" name="interest"><option value="">Choose one</option>{interests}<option>Something else</option></select></div>
        <div class="field"><label for="f-message">Message</label><textarea id="f-message" name="message"></textarea></div>
        <div style="position:absolute;left:-9999px" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <button class="btn btn-primary" type="submit">Send message</button>
        <p id="form-status" class="form-status" role="status"></p>
      </form>
    </div>
  </div>
</section>'''

OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'index.html').write_text(page('Climate Resilient Solutions | Solar and battery power for Ethiopia', 'Solar panels, battery backup, mini-grids, solar water pumps and hydroponic fodder for Ethiopian homes, businesses and farms.', '/', home))
(OUT / 'solutions.html').write_text(page('Solutions | Climate Resilient Solutions', 'Power backup, solar panels, off-grid mini-grids, solar water pumps and hydroponic fodder systems.', '/solutions', solutions))
(OUT / 'about.html').write_text(page('About and contact | Climate Resilient Solutions', 'Who Climate Resilient Solutions is, how we work, and how to contact our team.', '/about', about))
print('built', [p.name for p in OUT.glob('*.html')])
