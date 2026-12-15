(() => {
  const trace = document.getElementById('r2s-trace');
  if (!trace) return;
  const stage = document.getElementById('tr-stage');
  const layers = [...stage.querySelectorAll('video')];
  const count = document.getElementById('tr-count');
  const status = document.getElementById('tr-st');
  const steps = [...trace.querySelectorAll('.tr-steps li')];
  const chips = [...trace.querySelectorAll('.tr-chips span')];
  const inputs = [...trace.querySelectorAll('.tr-input button')];
  const have = [...trace.querySelectorAll('.tr-input .have i')];
  const HAVE = {
    yam: ['rgb', 'logs', 'depth', 'robot'],
    b: ['rgb', 'logs', 'depth', 'robot'],
    a: ['rgb', 'logs']
  };
  steps.forEach(li => li.insertAdjacentHTML('beforeend', '<i class="bar"><i></i></i>'));
  let index = -1, front = 0, visible = false, raf = 0, reqId = 0, mode = trace.dataset.in || 'yam';
  const src = step => step.dataset.src || step.dataset[mode === 'a' ? 'srcA' : 'srcB'] || '';
  const tools = step => (step.dataset.t || step.dataset[mode === 'a' ? 'tA' : 'tB'] || '').trim().split(/\s+/).filter(Boolean);

  function paintInput() {
    trace.dataset.in = mode;
    if (inputs.length) {
      inputs.forEach(b => b.classList.toggle('on', b.dataset.in === mode));
    }
    const active = HAVE[mode] || HAVE.yam;
    have.forEach(h => h.classList.toggle('on', active.includes(h.dataset.h)));
  }

  function show(i) {
    index = i;
    const myReq = ++reqId;
    const step = steps[i];
    const targetSrc = src(step);
    steps.forEach((s, k) => {
      s.classList.toggle('on', k === i);
      s.classList.toggle('done', k < i);
      s.querySelector('.bar > i').style.width = '0%';
    });
    const used = tools(step);
    chips.forEach(c => c.classList.toggle('on', used.includes(c.dataset.t)));
    status.textContent = 'working · step ' + (i + 1) + ' / ' + steps.length;
    count.textContent = String(i + 1).padStart(2, '0') + ' · ' + step.querySelector('b').textContent;

    const current = layers[front];
    if (current.getAttribute('src') === targetSrc) {
      current.classList.add('show');
      if (current.readyState >= 1) {
        try { current.currentTime = 0; } catch (_) {}
      }
      if (visible) current.play().catch(() => {});
    } else {
      const old = current, next = layers[1 - front];
      front = 1 - front;
      const alreadyLoaded = next.getAttribute('src') === targetSrc && next.readyState >= 2;
      if (!alreadyLoaded) {
        next.setAttribute('src', targetSrc);
        next.load();
      } else {
        try { next.currentTime = 0; } catch (_) {}
      }
      let revealed = false;
      const reveal = () => {
        if (revealed || myReq !== reqId) return;
        revealed = true;
        next.classList.add('show');
        old.classList.remove('show');
        setTimeout(() => { if (!old.classList.contains('show')) old.pause(); }, 600);
      };
      if (alreadyLoaded) {
        reveal();
      } else {
        next.addEventListener('playing', reveal, { once: true });
        next.addEventListener('loadeddata', reveal, { once: true });
        setTimeout(reveal, 1200);
      }
      if (visible) next.play().catch(() => {});
    }
    const list = step.parentElement;
    list.scrollTo({ top: step.offsetTop - list.offsetTop - 8, behavior: 'smooth' });
  }

  layers.forEach(v => v.addEventListener('ended', () => {
    if (v === layers[front]) show((index + 1) % steps.length);
  }));

  function tick() {
    const v = layers[front];
    if (index >= 0 && v.duration) {
      steps[index].querySelector('.bar > i').style.width = (100 * v.currentTime / v.duration).toFixed(2) + '%';
    }
    raf = requestAnimationFrame(tick);
  }

  steps.forEach((s, i) => s.addEventListener('click', () => show(i)));
  inputs.forEach(b => b.addEventListener('click', () => {
    if (b.dataset.in === mode) return;
    mode = b.dataset.in;
    paintInput();
    show(0);
  }));

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    const v = layers[front];
    if (visible) {
      if (index < 0) show(0); else v.play().catch(() => {});
      if (!raf) raf = requestAnimationFrame(tick);
    } else {
      layers.forEach(l => l.pause());
      cancelAnimationFrame(raf); raf = 0;
    }
  }, { threshold: 0.2 }).observe(trace);

  paintInput();
  if (layers[0].getAttribute('src') !== src(steps[0])) {
    layers[0].setAttribute('src', src(steps[0]));
  }
  layers[0].classList.add('show');
  front = 0;
  steps[0].classList.add('on');
  const firstTools = tools(steps[0]);
  chips.forEach(c => c.classList.toggle('on', firstTools.includes(c.dataset.t)));
})();

/* Eye improvement chart: trigger reliably even on fast programmatic scrolls */
(() => {
  const chart = document.querySelector('.eyechart');
  if (!chart) return;
  let io = null;
  const check = () => {
    const r = chart.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.98 && r.bottom > 0) {
      chart.classList.add('drawn');
      if (io) io.disconnect();
      window.removeEventListener('scroll', check);
    }
  };
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        chart.classList.add('drawn');
        io.disconnect();
        window.removeEventListener('scroll', check);
      }
    }, { threshold: 0.05 });
    io.observe(chart);
  }
  window.addEventListener('scroll', check, { passive: true });
  check();
})();

/* Left side-TOC scrollspy */
(() => {
  const links = [...document.querySelectorAll('.side-toc a[href^="#"]')];
  if (!links.length) return;
  const items = links
    .map(link => {
      const id = link.getAttribute('href').slice(1);
      const el = document.getElementById(id);
      return el ? { link, el } : null;
    })
    .filter(Boolean);
  if (!items.length) return;

  let activeLink = null;
  let scheduled = false;
  function updateActive() {
    scheduled = false;
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 10;
    let chosen = items[0];
    if (atBottom) {
      chosen = items[items.length - 1];
    } else {
      for (const item of items) {
        if (item.el.getBoundingClientRect().top <= 135) chosen = item;
      }
    }
    if (chosen.link !== activeLink) {
      if (activeLink) activeLink.classList.remove('is-active');
      activeLink = chosen.link;
      activeLink.classList.add('is-active');
    }
  }
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(updateActive);
    }
  };
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(schedule, { rootMargin: '-12% 0px -70% 0px', threshold: 0 });
    items.forEach(item => obs.observe(item.el));
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  updateActive();
})();

/* One-click copy with HTTP fallback */
(() => {
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject();
      } catch (e) {
        reject(e);
      } finally {
        document.body.removeChild(ta);
      }
    });
  }
  document.querySelectorAll('.copy-btn[data-copy]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      copyText(target.innerText.trim()).then(() => {
        const old = btn.textContent;
        btn.textContent = 'Copied!';
        btn.classList.add('is-copied');
        setTimeout(() => {
          btn.textContent = old;
          btn.classList.remove('is-copied');
        }, 1600);
      }).catch(() => {});
    });
  });
})();
