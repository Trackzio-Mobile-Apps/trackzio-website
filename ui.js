(() => {
  'use strict';
  const path = document.documentElement.dataset.page.replace(/\/$/, '');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const behavior = () => reducedMotion.matches ? 'instant' : 'smooth';

  function autoAdvance(container, advance, controls = []) {
    let resumeAt = 0;
    let touching = false;
    let timer;
    const stop = () => clearTimeout(timer);
    function start() {
      stop();
      if (reducedMotion.matches || document.hidden || touching ||
          container.matches(':hover, :focus-within')) return;
      timer = setTimeout(() => {
        advance();
        start();
      }, Math.max(0, resumeAt - performance.now()) + 4000);
    }
    for (const control of controls) {
      control?.addEventListener('click', () => {
        resumeAt = performance.now() + 8000;
        start();
      });
    }
    container.addEventListener('mouseenter', stop);
    container.addEventListener('mouseleave', start);
    container.addEventListener('touchstart', () => { touching = true; stop(); }, {passive:true});
    for (const event of ['touchend', 'touchcancel']) {
      container.addEventListener(event, () => { touching = false; start(); });
    }
    container.addEventListener('focusin', stop);
    container.addEventListener('focusout', () => queueMicrotask(start));
    document.addEventListener('visibilitychange', start);
    reducedMotion.addEventListener('change', start);
    start();
  }

  function setupCarousel(track) {
    const container = track.parentElement;
    const home = track.getAttribute('aria-label') === 'App reviews carousel';
    const otherApps = track.getAttribute('aria-label') === 'Other Trackzio apps';
    const dots = container.parentElement.querySelector('[role="tablist"]:not([aria-label="Filter reviews by app"])');
    const progress = dots?.previousElementSibling?.firstElementChild;
    const cards = Array.from(track.children);
    let visible = cards;
    const arrows = Array.from(container.querySelectorAll(':scope > button'));
    let previous = arrows.find(button => button.querySelector('.lucide-chevron-left'));
    let next = arrows.find(button => button.querySelector('.lucide-chevron-right'));

    // Only arrows available at the initial scroll position exist in the HTML.
    function mirror(original, direction) {
      const button = original.cloneNode(true);
      const from = direction === 'left' ? 'right' : 'left';
      button.className = button.className.replaceAll(from + '-', direction + '-');
      button.querySelector('svg').style.transform = 'rotate(180deg)';
      const label = original.getAttribute('aria-label') || 'Next reviews';
      button.setAttribute('aria-label', label.replace(/Previous|Next/, direction === 'left' ? 'Previous' : 'Next'));
      container.insertBefore(button, track);
      return button;
    }
    if (!previous && next) previous = mirror(next, 'left');
    if (!next && previous) next = mirror(previous, 'right');

    function step() {
      if (!track.hasAttribute('aria-label')) return track.clientWidth * .8;
      return visible[0].offsetWidth + parseFloat(getComputedStyle(track).columnGap);
    }
    function move(direction) {
      track.scrollBy({left: direction * step(), behavior: behavior()});
    }
    previous?.addEventListener('click', () => move(-1));
    next?.addEventListener('click', () => move(1));

    const sampleDot = dots?.firstElementChild?.cloneNode(true);
    function updateDots(active) {
      const start = home ? Math.max(0, Math.min(active - 3, visible.length - 7)) : 0;
      const end = home ? Math.min(visible.length, start + 7) : visible.length;
      if (home) {
        while (dots.childElementCount > end - start) dots.lastElementChild.remove();
        while (dots.childElementCount < end - start) dots.append(sampleDot.cloneNode(true));
      }
      Array.from(dots.children).forEach((dot, offset) => {
        const index = start + offset;
        const selected = index === active;
        dot.setAttribute('aria-selected', String(selected));
        dot.dataset.index = index;
        if (home) {
          const card = visible[index];
          const app = card.querySelector('.type-kicker').textContent;
          const author = card.querySelector('.font-semibold').textContent.replace(/^—\s*/, '');
          dot.setAttribute('aria-label', 'Go to ' + app + ' review from ' + author);
          const more = (index === start && start > 0) || (index === end - 1 && end < visible.length);
          dot.firstElementChild.className = 'rounded-full transition-all duration-200 ' +
            (selected ? 'h-2 w-5 bg-primary' : more ? 'h-1.5 w-1.5 bg-foreground/25' : 'h-2 w-2 bg-foreground/35');
        } else {
          dot.style.backgroundColor = selected ? progress.style.backgroundColor : 'hsl(var(--muted))';
          dot.style.transform = selected ? 'scale(1.25)' : 'scale(1)';
        }
      });
    }
    dots?.addEventListener('click', event => {
      const dot = event.target.closest('button');
      if (dot) track.scrollTo({left: visible[dot.dataset.index].offsetLeft, behavior: behavior()});
    });

    function update() {
      const max = track.scrollWidth - track.clientWidth;
      for (const [button, disabled] of [[previous, track.scrollLeft <= 10], [next, track.scrollLeft >= max - 10]]) {
        if (!button) continue;
        button.disabled = disabled;
        button.style.display = (home ? visible.length <= 1 : disabled) ? 'none' : '';
      }
      if (!dots) return;
      dots.parentElement.style.display = visible.length <= 1 ? 'none' : '';
      progress.style.width = (max > 0 ? Math.round(track.scrollLeft / max * 100) : 0) + '%';
      const center = track.scrollLeft + track.clientWidth / 2;
      let active = 0;
      if (max > 0) visible.forEach((card, i) => {
        if (card.offsetLeft + card.offsetWidth / 2 <= center) active = i;
      });
      updateDots(active);
    }
    if (home) {
      const tabs = Array.from(document.querySelectorAll('[aria-label="Filter reviews by app"] button'));
      const selected = tabs[0].className;
      const unselected = tabs[1].className;
      tabs.forEach((tab, index) => tab.addEventListener('click', () => {
        visible = cards.filter(card => !index || card.querySelector('.type-kicker').textContent.trim() === tab.textContent.trim());
        for (const card of cards) card.style.display = visible.includes(card) ? '' : 'none';
        tabs.forEach(button => {
          button.className = button === tab ? selected : unselected;
          button.style.backgroundColor = button === tab && index ? visible[0].querySelector('.type-kicker').style.color : '';
          button.setAttribute('aria-selected', String(button === tab));
        });
        track.scrollTo({left: 0, behavior: 'instant'});
        update();
      }));
    }
    track.addEventListener('scroll', update, {passive: true});
    new ResizeObserver(update).observe(track);
    const manualDelay = ['App screenshots carousel', 'Coinzy reviews'].includes(track.getAttribute('aria-label'));
    if (!otherApps) autoAdvance(container, () => {
      if (track.scrollWidth <= track.clientWidth) return;
      if (track.scrollLeft >= track.scrollWidth - track.clientWidth - 10) {
        track.scrollTo({left: 0, behavior: behavior()});
      } else move(1);
    }, manualDelay ? [previous, next, dots] : []);
    update();
  }

  function setupQuestions() {
    // Reuse the page's structured data for the complete question set.
    const data = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .flatMap(node => JSON.parse(node.textContent))
      .find(item => item['@type'] === 'FAQPage');
    const list = document.querySelector('section div[data-orientation="vertical"]');
    if (!data || !list) return;
    const template = list.firstElementChild.cloneNode(true);
    const more = path === '/partners' ? null : list.nextElementSibling?.querySelector('button');
    list.addEventListener('keydown', event => {
      const buttons = [...list.querySelectorAll('button[aria-controls]')].filter(b => !b.closest('[hidden]'));
      const index = buttons.indexOf(event.target);
      if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
      const last = buttons.length - 1;
      const next = {Home: 0, End: last, ArrowUp: index ? index - 1 : last,
        ArrowDown: index === last ? 0 : index + 1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      buttons[next].focus();
    });
    let closeCurrent;
    data.mainEntity.forEach((entry, index) => {
      const row = list.children[index] || template.cloneNode(true);
      const button = row.querySelector('button');
      const content = row.querySelector('[role="region"]');
      button.id = 'question-' + index;
      content.id = 'answer-' + index;
      button.setAttribute('aria-controls', content.id);
      content.setAttribute('aria-labelledby', button.id);
      button.firstChild.textContent = entry.name;
      const answer = document.createElement('div');
      answer.className = 'pb-4 pt-0 type-body';
      if (path === '/help') answer.style.whiteSpace = 'pre-line';
      answer.textContent = entry.acceptedAnswer.text;
      content.replaceChildren(answer);
      function toggle(open) {
        content.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
        for (const element of [button, button.parentElement, button.parentElement.parentElement, content]) {
          element.dataset.state = open ? 'open' : 'closed';
        }
        button.querySelector('svg').style.transform = open ? 'rotate(180deg)' : '';
      }
      button.addEventListener('click', () => {
        const open = content.hidden;
        closeCurrent?.();
        toggle(open);
        closeCurrent = () => toggle(false);
      });
      if (!row.isConnected) {
        row.style.opacity = '1';
        row.style.transform = 'none';
        row.hidden = true;
        list.append(row);
      }
    });
    more?.setAttribute('aria-expanded', 'false');
    more?.addEventListener('click', () => {
      const show = more.getAttribute('aria-expanded') !== 'true';
      Array.from(list.children).slice(3).forEach(row => {row.hidden = !show;});
      if (path === '/help') { more.hidden = true; return; }
      more.firstChild.textContent = show ? 'Show Less' : 'More';
      more.querySelector('svg').style.transform = show ? 'rotate(180deg)' : '';
      more.setAttribute('aria-expanded', String(show));
    });
  }

  function setupShowcase() {
    const apps = [
      {"id": "coinzy", "name": "Coinzy", "accentHsl": "174 60% 35%", "tagline": "Identify, value, and explore coins", "longDescription": "Coinzy is our wedge into the world of coins, where we're going deeper to understand collectors, refine our model, and build the playbook for adjacent hobbies. Today, the platform brings these experiences together: identify coins from around the world with AI, explore and search a global coin catalog, discover their history, rarity, and value. Build your collection, connect with fellow collectors, buy and sell coins, and ask an experienced numismatist for a second opinion right in the app.", "bullets": ["AI-powered identification & expert appraisal", "Global coin database", "Collection, community & marketplace"]},
      {"id": "banknotes", "name": "Banknote", "accentHsl": "152 55% 32%", "tagline": "Identify, value, and explore banknotes", "longDescription": "Banknote is our wedge into the world of banknotes, where we're going deeper to understand collectors, refine our model, and build the playbook for adjacent hobbies. Today, the platform brings these experiences together: identify banknotes from around the world with AI, explore and search a global banknote catalog, discover their history, rarity, value, and security features. Build your collection, connect with fellow collectors, and buy and sell banknotes in the app.", "bullets": ["AI-powered banknote identification", "Global currency database", "Collection, community & marketplace"]},
      {"id": "insecto", "name": "Insecto", "accentHsl": "78 45% 42%", "tagline": "Discover insects and learn about them instantly", "longDescription": "Point your camera at any insect and Insecto will identify it instantly. Get detailed information about species, habitat, behavior, and whether they are beneficial or harmful.", "bullets": ["Species identification", "Toxicity information", "Personal catalogue"]},
      {"id": "habiteazy", "name": "Habiteazy", "accentHsl": "270 55% 50%", "tagline": "Build positive habits and stay consistent", "longDescription": "Habiteazy makes habit building simple and rewarding. Track your streaks, set reminders, and visualize your progress with beautiful charts and motivational insights.", "bullets": ["Streak-based motivation", "Smart scheduling", "Visual progress charts"]},
      {"id": "rockzy", "name": "Rockzy", "accentHsl": "30 70% 45%", "tagline": "AI Rock & Mineral Identifier", "longDescription": "Scan, collect, and explore over 8,000+ rocks and minerals with powerful AI tools. Identify rocks instantly, chat with AI, and build your collection.", "bullets": ["AI rock identification", "8,000+ mineral database", "Collection management"]},
      {"id": "plantzy", "name": "Plantzy", "accentHsl": "174 45% 28%", "tagline": "Scan, track, identify and care for all plants", "longDescription": "Plantzy uses advanced image recognition to identify plants and gives detailed suggestions on their care and growth. With a litany of smart tools integrated in the app, plant care has never been easier.", "bullets": ["Plant ID from photos", "Care & watering guidance", "Your plant collection"]},
      {"id": "antiqzy", "name": "Antiqzy", "accentHsl": "32 60% 40%", "tagline": "Identify antiques, vintage items, and collectibles with AI", "longDescription": "Antiqzy helps you identify antiques, vintage items, and collectibles from photos. Get AI-generated insights like type, era, style, material, origin, condition indicators, and an estimated value range. Save items to collections, chat with AI, and optionally share or list items in the community/marketplace.", "bullets": ["App highlights", "From apps.json", "Add bullets in FloatingAppShowcase"]},
      {"id": "shroomzy", "name": "Shroomzy", "accentHsl": "95 35% 32%", "tagline": "Identify mushrooms by photo with AI, maps, toxicity details and a fungi guide.", "longDescription": "Shroomzy: Mushroom Identifier is an AI-powered mushroom identification app for nature lovers, mushroom hunters, foragers, students and anyone who wants to learn about fungi. Take a photo or upload one from your gallery to identify mushrooms and explore likely matches in seconds. Explore a fungi guide with edibility and toxicity details, use the mushroom map for seasonal discovery, save finds to your collection, ask AI about fungi, and share discoveries with the community.", "bullets": ["App highlights", "From apps.json", "Add bullets in FloatingAppShowcase"]}
    ];
    const layouts = Array.from(document.querySelectorAll('#apps h3'), title => {
      const details = title.parentElement;
      const layout = title.closest('.lg\\:hidden, .lg\\:grid');
      const chips = Array.from(layout.querySelectorAll('button[aria-pressed]'));
      return {details, title, chips, logo: layout.querySelector('img.object-contain')};
    });
    let current = 0;
    let pausedUntil = 0;
    let timer;
    function render(index, animate = true) {
      current = index;
      const app = apps[index];
      const hsl = app.accentHsl;
      const color = 'hsl(' + hsl + ')';
      layouts.forEach(({details, title, chips, logo}, layoutIndex) => {
        chips.forEach((button, i) => {
          const selected = index === i;
          button.setAttribute('aria-pressed', String(selected));
          button.style.borderColor = selected ? color : 'hsl(var(--border))';
          button.style.background = selected
            ? `linear-gradient(135deg, hsl(${hsl} / 0.08), hsl(${hsl} / 0.02))`
            : 'hsl(var(--card))';
          button.style.transform = selected ? 'scale(1.02)' : '';
          button.style.opacity = selected ? '1' : '0.85';
          button.querySelector('span').style.color = selected ? color : 'hsl(var(--foreground))';
        });
        const chipImage = chips[index].querySelector('img');
        logo.srcset = chipImage.srcset;
        logo.src = chipImage.src;
        logo.alt = chips[index].getAttribute('aria-label');
        logo.style.filter = layoutIndex ? `drop-shadow(0 20px 40px hsl(${hsl} / 0.28))`
          : `drop-shadow(0 24px 48px hsl(${hsl} / 0.3))`;
        const badge = details.querySelector('span');
        badge.textContent = logo.alt;
        badge.style.color = color;
        badge.style.backgroundColor = `hsl(${hsl} / 0.1)`;
        title.textContent = app.tagline;
        details.querySelector('p').textContent = app.longDescription;
        details.querySelectorAll('li').forEach((item, i) => {
          item.firstElementChild.style.backgroundColor = `hsl(${hsl} / 0.12)`;
          item.firstElementChild.style.color = color;
          item.lastElementChild.textContent = app.bullets[i];
        });
        const link = details.querySelector('a');
        link.href = 'apps/' + app.id + '/index.html';
        link.style.boxShadow = `0 4px 16px -4px hsl(${hsl} / 0.3)`;
        if (animate && !reducedMotion.matches) {
          logo.animate([{opacity: 0, transform: 'scale(0.9)'}, {opacity: 1, transform: 'none'}], 350);
          details.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], 350);
        }
      });
    }
    function rotate() {
      clearInterval(timer);
      if (!reducedMotion.matches) timer = setInterval(() => {
        if (performance.now() >= pausedUntil) render((current + 1) % apps.length);
      }, 3500);
    }
    layouts.forEach(({chips, details}) => {
      chips.forEach((chip, index) => chip.addEventListener('click', () => {
        pausedUntil = performance.now() + 8000;
        render(index);
        rotate();
        window.gtag?.('event', 'showcase_app_select', {app_name: apps[index].name});
      }));
      details.querySelector('a').addEventListener('click', () => {
        window.gtag?.('event', 'showcase_explore_click', {app_name: apps[current].name});
      });
    });
    reducedMotion.addEventListener('change', rotate);
    render(0, false);
    rotate();
  }

  // Blog previews and careers slides change after the initial page load.
  const imageWidths = {
  "nature-ai-1": [
    320,
    640,
    1200
  ],
  "nature-ai-2": [
    320,
    640,
    1200
  ],
  "personal-growth-1": [
    320,
    640,
    1200
  ],
  "personal-growth-2": [
    320,
    640,
    1024
  ],
  "product-updates-1": [
    320,
    640,
    1200
  ],
  "product-updates-2": [
    320,
    640,
    1200
  ],
  "technology-1": [
    320,
    640,
    1200
  ],
  "technology-2": [
    320,
    640,
    1200
  ],
  "tips-tricks-1": [
    320,
    640,
    1200
  ],
  "tips-tricks-2": [
    320,
    640,
    1200
  ],
  "innovation": [
    320,
    640,
    1200
  ],
  "remote-work": [
    320,
    640,
    1200
  ],
  "team-collab": [
    320,
    640,
    1200
  ],
  "team-fun": [
    320,
    640,
    1200
  ]
};
  function changeImage(image, name) {
    const path = '../assets/responsive/' + name + '-';
    const widths = imageWidths[name];
    image.srcset = widths.map(w => path + w + '.webp ' + w + 'w').join(', ');
    image.src = path + widths.at(-1) + '.webp';
  }

  function setupCareers() {
    const photos = [
      ['team-collab', 'Team collaborating in office'],
      ['innovation', 'Brainstorming and innovation session'],
      ['remote-work', 'Remote work setup'],
      ['team-fun', 'Team fun outing']
    ];
    const previous = document.querySelector('section button .lucide-chevron-left')?.parentElement;
    if (!previous) return;
    const holder = previous.parentElement;
    const image = holder.querySelector('img');
    const next = previous.nextElementSibling;
    const dots = Array.from(next.nextElementSibling.children);
    let current = 0;
    function show(index) {
      current = (index + photos.length) % photos.length;
      changeImage(image, photos[current][0]);
      image.alt = photos[current][1];
      dots.forEach((dot, i) => {
        dot.className = 'w-2 h-2 rounded-full transition-all ' + (i === current ? 'bg-primary w-5' : 'bg-background/60');
        dot.setAttribute('aria-pressed', String(i === current));
      });
    }
    previous.setAttribute('aria-label', 'Previous photo');
    next.setAttribute('aria-label', 'Next photo');
    previous.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    dots.forEach((dot, i) => {
      dot.setAttribute('aria-label', photos[i][1]);
      dot.addEventListener('click', () => show(i));
    });
    show(0);
    autoAdvance(holder, () => show(current + 1));
  }

  function setupBlog(articles) {
    const section = document.querySelector('#featured-articles');
    const categories = Array.from(section.querySelectorAll('.flex-wrap button'));
    const list = section.querySelector('.overflow-y-auto');
    const links = Array.from(list.querySelectorAll('button'));
    const preview = section.querySelector('a');
    const categoryClasses = categories.slice(0, 2).map(button => button.className);
    const linkClasses = links.map(button => button.className);
    const titleClasses = links.map(button => button.querySelector('h3').className);
    function chooseCategory(tab) {
      categories.forEach(button => {
        button.className = categoryClasses[button === tab ? 0 : 1];
        button.setAttribute('aria-pressed', String(button === tab));
      });
      const filtered = articles.filter(article => article.category === tab.textContent.trim());
      const rows = filtered.map(article => {
        const row = links[0].cloneNode(true);
        row.querySelector('h3').textContent = article.title;
        row.querySelector('p').textContent = article.author + ' · ' + article.dateDisplay;
        row.addEventListener('click', () => {
          rows.forEach(button => {
            const style = button === row ? 0 : 1;
            button.className = linkClasses[style];
            button.querySelector('h3').className = titleClasses[style];
            button.setAttribute('aria-pressed', String(button === row));
          });
          preview.href = article.slug + '/index.html';
          const image = preview.querySelector('img');
          changeImage(image, article.image.split('/').pop().split('.')[0]);
          image.alt = article.title;
          preview.querySelector('h2').textContent = article.title;
          preview.querySelector('p').textContent = article.excerpt;
          const time = preview.querySelector('.lucide-clock').parentElement;
          time.previousElementSibling.textContent = article.category;
          time.lastChild.textContent = ' ' + article.readTime;
        });
        return row;
      });
      list.replaceChildren(...rows);
      rows[0].click();
    }
    categories.forEach(tab => tab.addEventListener('click', () => chooseCategory(tab)));
    chooseCategory(categories[0]);
  }

  if (!path || path.startsWith('/apps/')) {
    document.querySelectorAll('section .overflow-x-auto.snap-x').forEach(setupCarousel);
    if (path) setupQuestions();
    else {
      setupShowcase();
      const products = Array.from(document.querySelectorAll('section .cursor-pointer'))
        .find(element => element.textContent.trim() === 'Our Products');
      if (products) {
        products.tabIndex = 0;
        products.setAttribute('role', 'button');
        products.addEventListener('click', () => document.getElementById('apps').scrollIntoView({behavior: behavior()}));
        products.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            products.click();
          }
        });
      }
    }
  }
  if (path === '/partners' || path === '/help') setupQuestions();
  if (path === '/careers') setupCareers();
  if (path === '/blog') setupBlog([
    {"title": "Why Small Habits Beat Big Resolutions Every Time", "slug": "small-habits-beat-big-resolutions", "dateDisplay": "Mar 20, 2026", "category": "Personal Growth", "excerpt": "Most people try to change everything at once — and fail. Discover why tiny, consistent actions compound into life-changing results.", "readTime": "8 min", "image": "/assets/blog/personal-growth-1.jpg", "author": "Aayushya Aggarwal"},
    {"title": "The Hidden Cost of Overthinking (And How It Quietly Holds You Back)", "slug": "hidden-cost-of-overthinking", "dateDisplay": "Mar 18, 2026", "category": "Personal Growth", "excerpt": "Overthinking feels productive. But somewhere between the second and third loop of the same thought, planning quietly becomes paralysis.", "readTime": "7 min", "image": "/assets/blog/personal-growth-2.jpg", "author": "Aayushya Aggarwal", "featured": true},
    {"title": "How AI is Helping Us Fall Back in Love with Nature", "slug": "ai-helping-love-nature", "dateDisplay": "Mar 14, 2026", "category": "Nature & AI", "excerpt": "What if, instead of pulling us away from nature, technology could help us see it more clearly than ever before?", "readTime": "9 min", "image": "/assets/blog/nature-ai-1.jpg", "author": "Trackzio Team"},
    {"title": "From Data to Discovery: How AI is Making Nature Accessible to Everyone", "slug": "data-to-discovery-ai-nature", "dateDisplay": "Mar 10, 2026", "category": "Nature & AI", "excerpt": "Nature has always been complex. AI-powered tools are collapsing the knowledge barrier, turning anyone with a smartphone into a casual naturalist.", "readTime": "8 min", "image": "/assets/blog/nature-ai-2.jpg", "author": "Trackzio Team"},
    {"title": "The Simplicity Advantage: Why Less Is Winning in Tech", "slug": "simplicity-advantage-tech", "dateDisplay": "Mar 6, 2026", "category": "Technology", "excerpt": "Technology is becoming more powerful every day. Yet the products people love most are rarely the most complex — they're the simplest.", "readTime": "9 min", "image": "/assets/blog/technology-1.jpg", "author": "Aayushya Aggarwal"},
    {"title": "The Psychology Behind Great Apps: Why Some Products Just Feel Right", "slug": "psychology-behind-great-apps", "dateDisplay": "Mar 2, 2026", "category": "Technology", "excerpt": "Have you ever opened an app and immediately felt at ease? That's not a happy accident — that's psychology applied deliberately.", "readTime": "8 min", "image": "/assets/blog/technology-2.jpg", "author": "Aayushya Aggarwal"},
    {"title": "Building Trackzio: Why Great Products Are Never Finished", "slug": "building-trackzio-never-finished", "dateDisplay": "Feb 26, 2026", "category": "Product Updates", "excerpt": "Launch day is just the beginning. The real work starts the moment real users touch what you've built and show you what you missed.", "readTime": "7 min", "image": "/assets/blog/product-updates-1.jpg", "author": "Trackzio Team"},
    {"title": "What Goes Into Every Update: The Thinking You Don't See", "slug": "what-goes-into-every-update", "dateDisplay": "Feb 22, 2026", "category": "Product Updates", "excerpt": "Behind every change — even a small one — there's a long chain of observation, debate, decision-making, and testing.", "readTime": "10 min", "image": "/assets/blog/product-updates-2.jpg", "author": "Trackzio Team"},
    {"title": "How to Stay Consistent Even When You Don't Feel Motivated", "slug": "stay-consistent-without-motivation", "dateDisplay": "Feb 18, 2026", "category": "Tips & Tricks", "excerpt": "You won't feel motivated every day. The problem isn't the low days — it's what most people do on them.", "readTime": "8 min", "image": "/assets/blog/tips-tricks-1.jpg", "author": "Aayushya Aggarwal"},
    {"title": "How to Manage Your Time When Everything Feels Urgent", "slug": "manage-time-everything-urgent", "dateDisplay": "Feb 14, 2026", "category": "Tips & Tricks", "excerpt": "Most people have enough time. What they don't have is clarity about which things actually deserve their attention.", "readTime": "9 min", "image": "/assets/blog/tips-tricks-2.jpg", "author": "Aayushya Aggarwal"}
  ]);
})();
