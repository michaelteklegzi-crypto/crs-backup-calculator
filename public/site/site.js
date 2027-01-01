// Mobile menu
const menuBtn = document.querySelector('.menu-btn');
const nav = document.querySelector('.nav');
if (menuBtn && nav) {
  menuBtn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
}

// Hero: the sun sits where it is right now in Addis Ababa (UTC+3), between 06:00 and 18:00
const arc = document.getElementById('sun-arc');
if (arc) {
  const done = document.getElementById('sun-done');
  const sun = document.getElementById('sun');
  const clock = document.getElementById('sun-time');
  const now = new Date();
  const addis = (now.getUTCHours() + 3 + now.getUTCMinutes() / 60) % 24;
  const daytime = addis >= 6 && addis <= 18;
  const hour = daytime ? addis : 10;
  const target = (hour - 6) / 12;
  const total = arc.getTotalLength();
  if (clock && daytime) {
    const h = Math.floor(addis), m = Math.floor((addis - h) * 60);
    clock.textContent = `Now in Addis Ababa, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const place = (f) => {
    const p = arc.getPointAtLength(total * f);
    sun.setAttribute('transform', `translate(${p.x} ${p.y})`);
    done.style.strokeDasharray = `${total * f} ${total}`;
  };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) place(target);
  else {
    const start = performance.now(), dur = 1800;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      place(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    place(0); requestAnimationFrame(step);
  }
}

// Home page estimator: sizes were worked out by the calculator's engine when the site was built
const estData = document.getElementById('est-data');
if (estData) {
  const data = JSON.parse(estData.textContent);
  const building = document.getElementById('est-building');
  const show = () => {
    const [g, i] = building.value.split('-').map(Number);
    const p = data[g][i];
    const [battery, inverter, solar] = p.sizes[document.querySelector('[name=est-hours]:checked').value];
    document.getElementById('est-battery').textContent = battery;
    document.getElementById('est-inverter').textContent = inverter;
    document.getElementById('est-solar').textContent = solar;
    document.getElementById('est-loads').textContent = p.loads.join(', ');
  };
  document.getElementById('estimate').addEventListener('change', show);
  show();
}

// Links such as /contact?about=solar-pumps choose the subject for the visitor
const interest = document.getElementById('f-interest');
if (interest) {
  const about = new URLSearchParams(location.search).get('about');
  const match = [...interest.options].find((o) => about && o.dataset.key === about);
  if (match) match.selected = true;
}

// Contact form: saved as a lead in the admin portal
const SUPABASE_URL = 'https://sgujhtscljahoagparmc.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNndWpodHNjbGphaG9hZ3Bhcm1jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxMTg4NTIsImV4cCI6MjA5MjY5NDg1Mn0.H_uFMPX_ZYpeLkZ0CF2ZUKQL5yXVG7QmCtNCuYqaLMA';
const form = document.getElementById('contact-form');
if (form) {
  const status = document.getElementById('form-status');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d.website) return; // spam trap
    if (!d.name.trim() || (!d.email.trim() && !d.phone.trim())) {
      status.className = 'form-status err';
      status.textContent = 'Add your name and an email or phone number so we can reply.';
      (d.name.trim() ? form.email : form.name).focus();
      return;
    }
    const button = form.querySelector('button[type=submit]');
    button.disabled = true; button.textContent = 'Sending…';
    status.className = 'form-status'; status.textContent = '';
    const row = {
      id: crypto.randomUUID(), name: d.name.trim(), email: d.email.trim() || null,
      phone: d.phone.trim() || null, company: d.company.trim() || null,
      location: d.city.trim() || null, source: 'website', status: 'new',
      message: [d.interest ? `Interested in: ${d.interest}` : '', d.message.trim()].filter(Boolean).join('\n\n') || null,
    };
    const send = (body) => fetch(`${SUPABASE_URL}/rest/v1/leads`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    });
    try {
      let res = await send(row);
      if (!res.ok && res.status === 400) { // message column not added yet: save the contact without it
        const { message, ...rest } = row; res = await send(rest);
      }
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      status.classList.add('ok');
      status.textContent = 'Request sent. Our team will get back to you soon.';
      button.textContent = 'Request sent';
    } catch {
      status.classList.add('err');
      status.innerHTML = 'Your request could not be sent. Check your connection and try again, or call or email us at <a href="mailto:info@crs-worldwide.com">info@crs-worldwide.com</a>.';
      button.disabled = false; button.textContent = 'Send request';
    }
  });
}
