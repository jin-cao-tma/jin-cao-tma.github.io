(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const heroTrack = document.getElementById('hero-film-track');
  if (window.matchMedia('(max-width: 700px)').matches) {
    const hockeyClip = heroTrack?.querySelector('.hero-film-hockey');
    if (hockeyClip) heroTrack.prepend(hockeyClip);
  }
  const videos = [...document.querySelectorAll('video[data-film]')];
  const visibleVideos = new WeakSet();
  const openingSeeks = new WeakSet();
  function isOverVideoControls(video, event) {
    // Leave the native controls at the bottom of a video available for seeking.
    return video?.controls && event.clientY >= video.getBoundingClientRect().bottom - 48;
  }
  function load(video) {
    const source = video.querySelector('source[data-src]');
    if (source) { source.src = source.dataset.src; source.removeAttribute('data-src'); video.load(); }
  }
  function playVisibleVideo(video) {
    if (!visibleVideos.has(video) || reducedMotion.matches || video.dataset.userControlled || openingSeeks.has(video)) return;
    if (video.dataset.firstPlayAt !== undefined) {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const start = Number(video.dataset.firstPlayAt);
      delete video.dataset.firstPlayAt;
      if (start > 0 && start < video.duration) {
        openingSeeks.add(video);
        video.addEventListener('seeked', () => {
          openingSeeks.delete(video);
          playVisibleVideo(video);
        }, { once: true });
        // Set the first position once. The native loop then restarts at zero.
        video.currentTime = start;
        return;
      }
    }
    video.play().catch(() => {});
  }
  function showVideo(video) {
    visibleVideos.add(video);
    load(video);
    playVisibleVideo(video);
  }
  // Native controls always work. Save explicit user pauses when scrolling.
  for (const video of videos) {
    video.muted = true;
    const markUserControlled = () => { video.dataset.userControlled = 'true'; };
    video.addEventListener('pointerdown', event => {
      if (!heroTrack?.contains(video) || isOverVideoControls(video, event)) markUserControlled();
    });
    video.addEventListener('click', markUserControlled);
    video.addEventListener('keydown', markUserControlled);
    if (video.dataset.firstPlayAt !== undefined) {
      video.addEventListener('loadedmetadata', () => playVisibleVideo(video), { once: true });
    }
    if (reducedMotion.matches) { video.removeAttribute('autoplay'); video.pause(); }
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.isIntersecting) showVideo(video);
        else {
          visibleVideos.delete(video);
          if (!video.paused) video.pause();
        }
      }
    }, { threshold: 0.18 });
    videos.forEach(video => observer.observe(video));
  } else {
    for (const video of videos) {
      if (video.dataset.firstPlayAt !== undefined) showVideo(video);
      else load(video);
    }
  }
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) videos.forEach(video => video.pause());
  });

  // Keep multi-card grid thumbnails borderless at rest; reveal native controls on hover, focus, or click.
  const gridVideos = document.querySelectorAll('.demo-grid video');
  for (const video of gridVideos) {
    video.tabIndex = 0;
    let hovered = false;
    let focused = false;
    const syncControls = () => {
      video.controls = hovered || focused || (video.dataset.userControlled === 'true' && video.paused);
    };
    video.addEventListener('mouseenter', () => { hovered = true; syncControls(); });
    video.addEventListener('mouseleave', () => { hovered = false; syncControls(); });
    video.addEventListener('focus', () => { focused = true; syncControls(); });
    video.addEventListener('blur', () => { focused = false; syncControls(); });
    video.addEventListener('click', () => { video.dataset.userControlled = 'true'; video.controls = true; });
    video.addEventListener('pause', syncControls);
    video.addEventListener('play', syncControls);
  }

  if (!heroTrack) return;
  const previous = heroTrack.parentElement.querySelector('.hero-film-prev');
  const next = heroTrack.parentElement.querySelector('.hero-film-next');
  const clips = [...heroTrack.children];
  const driftDuration = 90_000;
  let driftElapsed = 0;
  let lastDriftFrame;
  let driftFrame = 0;
  let driftStopped = false;
  let trackInView = !('IntersectionObserver' in window);

  function pauseDrift() {
    cancelAnimationFrame(driftFrame);
    driftFrame = 0;
    lastDriftFrame = undefined;
  }
  function stopDrift() {
    driftStopped = true;
    pauseDrift();
    heroTrack.classList.remove('is-drifting');
  }
  function drift(timestamp) {
    driftElapsed = Math.min(driftDuration, driftElapsed + timestamp - (lastDriftFrame ?? timestamp));
    lastDriftFrame = timestamp;
    const distance = heroTrack.scrollWidth - heroTrack.clientWidth;
    heroTrack.scrollLeft = distance * (driftElapsed / driftDuration);
    if (driftElapsed === driftDuration) stopDrift();
    else driftFrame = requestAnimationFrame(drift);
  }
  function syncDrift() {
    if (driftStopped) return;
    if (reducedMotion.matches || document.hidden || !trackInView) {
      pauseDrift();
    } else if (!driftFrame && heroTrack.scrollWidth > heroTrack.clientWidth) {
      heroTrack.classList.add('is-drifting');
      driftFrame = requestAnimationFrame(drift);
    }
  }

  function updateArrows() {
    previous.hidden = heroTrack.scrollLeft <= 1;
    next.hidden = heroTrack.scrollWidth - heroTrack.clientWidth - heroTrack.scrollLeft <= 1;
  }
  function moveCarousel(direction) {
    const { scrollLeft, clientWidth, scrollWidth } = heroTrack;
    const stops = clips.map(clip => Math.min(scrollWidth - clientWidth, clip.offsetLeft - clips[0].offsetLeft));
    const target = direction > 0
      ? stops.find(stop => stop > scrollLeft + 1)
      : stops.reverse().find(stop => stop < scrollLeft - 1);
    stopDrift();
    if (target === undefined) return;
    heroTrack.scrollTo({
      left: target,
      behavior: reducedMotion.matches ? 'instant' : 'smooth'
    });
  }
  previous.addEventListener('click', () => moveCarousel(-1));
  next.addEventListener('click', () => moveCarousel(1));
  heroTrack.addEventListener('scroll', updateArrows, { passive: true });
  window.addEventListener('resize', () => {
    updateArrows();
    syncDrift();
  });
  heroTrack.addEventListener('keydown', event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.target !== heroTrack || !direction) return;
    event.preventDefault();
    moveCarousel(direction);
  });
  updateArrows();

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      trackInView = entry.intersectionRatio >= 0.25;
      syncDrift();
    }, { threshold: 0.25 });
    observer.observe(heroTrack);
  }
  document.addEventListener('visibilitychange', syncDrift);
  reducedMotion.addEventListener('change', syncDrift);
  heroTrack.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) stopDrift();
  }, { passive: true });
  syncDrift();

  // Touch and trackpad gestures use the native horizontal scroller.
  let drag = null;
  heroTrack.addEventListener('pointerdown', event => {
    stopDrift();
    if (event.pointerType !== 'mouse' || event.button !== 0 ||
        isOverVideoControls(event.target.closest('video'), event)) return;
    drag = { id: event.pointerId, x: event.clientX, scrollLeft: heroTrack.scrollLeft };
  });
  heroTrack.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!heroTrack.hasPointerCapture(drag.id)) {
      if (Math.abs(distance) < 6) return;
      heroTrack.setPointerCapture(drag.id);
      heroTrack.classList.add('is-dragging');
    }
    event.preventDefault();
    heroTrack.scrollLeft = drag.scrollLeft - distance;
  });
  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    heroTrack.classList.remove('is-dragging');
  }
  heroTrack.addEventListener('pointerup', finishDrag);
  heroTrack.addEventListener('pointercancel', finishDrag);
  heroTrack.addEventListener('lostpointercapture', finishDrag);
  heroTrack.addEventListener('pointerleave', event => {
    if (!heroTrack.hasPointerCapture(event.pointerId)) finishDrag(event);
  });
})();
