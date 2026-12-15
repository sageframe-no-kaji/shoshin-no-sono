import { markSamples, timelineHtml } from './explainer.js';
import { createIndexer, loadWorks } from './indexer.js';
import { composePlate } from './plate.js';
import { mountRecursiveLandscape } from './recursive-landscape-page.js';

const timeline = document.querySelector('#timeline');
if (timeline) {
  fetch('./timeline.json').then(response => {
    if (!response.ok) throw new Error('Timeline unavailable');
    return response.json();
  }).then(rows => { timeline.innerHTML = timelineHtml(rows); })
    .catch(() => { timeline.textContent = 'The build record could not be loaded.'; });
}

const preview = document.querySelector('#small-map');
if (preview) {
  loadWorks().then(data => {
    const plate = composePlate(createIndexer(data), { themes: [], media: [], status: [] }, 61);
    preview.setAttribute('viewBox', `0 0 ${plate.width} ${plate.height}`);
    preview.innerHTML = plate.svg;
    const samples = markSamples(plate.field.archipelago?.islands[0]);
    for (const [kind, svg] of Object.entries(samples)) {
      const target = document.querySelector(`[data-sample="${kind}"]`);
      if (target) target.innerHTML = svg;
    }
  }).catch(() => { preview.setAttribute('hidden', ''); });
}

mountRecursiveLandscape();
