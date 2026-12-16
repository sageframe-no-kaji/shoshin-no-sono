import { timelineHtml } from './explainer.js';
import { mountRecursiveLandscape } from './recursive-landscape-page.js';

const timeline = document.querySelector('#timeline');
if (timeline) {
  fetch('./timeline.json').then(response => {
    if (!response.ok) throw new Error('Timeline unavailable');
    return response.json();
  }).then(rows => { timeline.innerHTML = timelineHtml(rows); })
    .catch(() => { timeline.textContent = 'The build record could not be loaded.'; });
}

/**
 * Do some work once an element is within two screens of the window, so the
 * page opens, and answers, without it (ho-08.67).
 * @param {Element} el @param {() => void} work
 */
const whenNear = (el, work) => {
  const watch = new IntersectionObserver((seen) => {
    if (!seen.some((entry) => entry.isIntersecting)) return;
    watch.disconnect();
    work();
  }, { rootMargin: '200% 0px' });
  watch.observe(el);
};

const preview = document.querySelector('#small-map');
if (preview) {
  const worker = new Worker(new URL('./essay-worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => { preview.setAttribute('hidden', ''); };
  worker.onmessage = ({ data }) => {
    worker.terminate();
    for (const [kind, svg] of Object.entries(data.samples)) {
      const target = document.querySelector(`[data-sample="${kind}"]`);
      if (target) target.innerHTML = String(svg);
    }
    preview.setAttribute('viewBox', `0 0 ${data.width} ${data.height}`);
    whenNear(preview.parentElement ?? preview, () => { preview.innerHTML = data.svg; });
  };
}

const landscape = document.querySelector('#recursive');
if (landscape) whenNear(landscape, mountRecursiveLandscape);
