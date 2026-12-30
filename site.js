(() => {
  const header = document.querySelector('header');
  const page = document.documentElement.dataset.page;
  function track(name, params = {}) {
    window.gtag?.('event', name, {page_name: page, url: location.href, timestamp: Date.now(), ...params});
  }
  const pageName = page.split('/').filter(Boolean).pop() || 'home';
  const pageViews = {home:'page_view_home', about:'about us_page_view', partners:'partners_page_view',
    careers:'Career_page_view', blog:'blog_page_view', privacy:'page_view_privacy', help:'help_page_view'};
  track(page.startsWith('/apps/') ? pageName + '_page_view' : pageViews[pageName] || 'page_view',
    {page_name:pageName, from_page:document.referrer});
  let firstPage = true;
  try {
    firstPage = !sessionStorage.getItem('trackzio_session');
    sessionStorage.setItem('trackzio_session', '1');
  } catch { /* Private browsing can disable storage. */ }
  if (firstPage) track('site_open', {page_name:'entry'});
  try {
    if (!localStorage.getItem('trackzio_visited')) {
      track('first_visit', {page_name:'entry'});
      localStorage.setItem('trackzio_visited', 'true');
    }
  } catch { /* Storage may be disabled. */ }
  function scrollDepth() {
    if ((scrollY + innerHeight) / document.documentElement.scrollHeight >= 0.5) {
      track('scroll_50', {page_name:pageName});
      removeEventListener('scroll', scrollDepth);
    }
  }
  addEventListener('scroll', scrollDepth, {passive: true});
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        entry.target.classList.add('entered');
      }
    });
    document.querySelectorAll('main section > .container-site > :is(div,h1,h2,p), main section > .container-site > .grid > *')
      .forEach(node => {
        if (node.querySelector('.snap-x, form') || node.closest('#apps') || node.classList.contains('grid')) return;
        node.style.setProperty('--entrance-delay', Math.min(4, [...node.parentNode.children].indexOf(node)) * 80 + 'ms');
        observer.observe(node);
      });
    if (page === '/') document.querySelector('main .cursor-pointer .lucide-chevron-down')?.classList.add('scroll-cue');
  }
  if (header) {
    const desktop = header.querySelector('nav button');
    const toggle = header.querySelector('[aria-label="Open menu"]');
    const mega = document.getElementById('mega');
    const mobile = document.getElementById('mobile');
    const apps = mobile.querySelector('button');
    const icon = toggle.innerHTML;
    function reveal(button, panel, open) {
      panel.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.querySelector('.lucide-chevron-down')?.classList.toggle('rotate-180', open);
    }
    function menu(open) {
      reveal(toggle, mobile, open);
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      toggle.innerHTML = open ? '<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M6 18L18 6"/></svg>' : icon;
      if (!open) reveal(apps, apps.nextElementSibling, false);
    }
    function close() {
      reveal(desktop, mega, false);
      menu(false);
    }
    close();
    let timer;
    for (const area of [desktop, mega]) {
      area.onmouseenter = () => {
        clearTimeout(timer);
        reveal(desktop, mega, true);
      };
      area.onmouseleave = () => {
        timer = setTimeout(() => reveal(desktop, mega, false), 200);
      };
    }
    desktop.onclick = () => reveal(desktop, mega, mega.hidden);
    toggle.onclick = () => menu(mobile.hidden);
    apps.onclick = () => reveal(apps, apps.nextElementSibling, apps.nextElementSibling.hidden);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') close();
    });
    document.addEventListener('click', event => {
      if (!event.composedPath().includes(header)) close();
    });
    header.addEventListener('click', event => {
      const item = event.target.closest('button,a');
      if (!item) return;
      const label = item.textContent.trim();
      const name = {'Explore Apps':'header_explore_apps', 'Our Apps':'header_explore_apps',
        'About Us':'header_About us_apps', 'Partners':'header_partners', 'Blog':'header_blog_apps',
        'Careers':'header_career_apps', 'Help Center':'header_help center_apps'}[label];
      if (name) track(name);
      if (label === 'Explore Apps') {
        close();
        if (page !== '/') location.href = header.querySelector('a[aria-label="Trackzio Home"]').href + '#apps';
        else document.getElementById('apps').scrollIntoView({behavior:'smooth'});
      }
    });
  }
  const appNames = {
    "coinzy": "Coinzy - Coin AI Identification",
    "banknotes": "Banknote Identification AI",
    "insecto": "Insecto AI: Bug Identifier",
    "habiteazy": "Habit Eazy - Habit & To Do Pal",
    "rockzy": "Rockzy: AI Rock Identifier",
    "plantzy": "Plantzy AI: Plant Care and ID",
    "antiqzy": "Antiqzy AI: Antique Identifier",
    "shroomzy": "Shroomzy: Mushroom Identifier"
};
  addEventListener('load', () => {
    const elapsed = Math.round(performance.now());
    if (elapsed > 5000) track('slow_load', {page_name:pageName, load_time:elapsed});
  }, {once:true});
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link.closest('footer')) {
      const social = link.getAttribute('aria-label')?.split(' ').pop().toLowerCase();
      if (['linkedin','instagram','facebook','youtube'].includes(social)) track('footer_' + social + '_click');
    } else if (link.closest('[aria-label="Other Trackzio apps"]')) {
      const id = link.pathname.split('/').at(-2);
      track('app_detail_other_app_click', {from_app:pageName, to_app:id, app_name:link.querySelector('h3,h4')?.textContent.trim()});
    } else if (page === '/' && link.closest('main') && link.textContent.trim() === 'Discover Our Story') {
      track('hero_discover_story', {page_name:'home'});
    } else if (page === '/careers' && link.closest('main') && link.textContent.trim() === 'View Role') {
      let card = link.parentElement;
      while (card && !card.querySelector('h3')) card = card.parentElement;
      track('hiring_form_open', {page_name:'careers', role:card?.querySelector('h3').textContent.trim()});
    }
  });
  document.querySelectorAll('[data-store]').forEach(button => {
    button.onclick = () => {
      const platform = button.dataset.store.includes('play.google') ? 'android' : 'ios';
      track(page.split('/')[2] + '_' + platform + '_download', {platform, app_name:appNames[pageName]});
      window.open(button.dataset.store, '_blank', 'noopener,noreferrer');
    };
  });
})();
