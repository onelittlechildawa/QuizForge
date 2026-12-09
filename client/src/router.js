import { bindHeaderActions, renderHeader } from './components/header.js';
import { renderFooter } from './components/footer.js';
import { refreshIcons } from './icons.js';
import { homePage } from './pages/home.js';
import { discoverPage } from './pages/discover.js';
import { profilePage } from './pages/profile.js';
import { creatorPage } from './pages/creator.js';
import { quizPage } from './pages/quiz.js';
import { resultPage } from './pages/result.js';

const routes = [
  { pattern: /^\/$/, page: homePage },
  { pattern: /^\/discover$/, page: discoverPage },
  { pattern: /^\/me$/, page: profilePage },
  { pattern: /^\/create$/, page: creatorPage },
  { pattern: /^\/quiz\/([^/]+)$/, page: quizPage, params: ['id'] },
  { pattern: /^\/result\/([^/]+)$/, page: resultPage, params: ['id'] }
];

function parseHash() {
  const raw = window.location.hash.slice(1) || '/';
  const [withoutAnchor, anchor = ''] = raw.split('#');
  const [path, queryString = ''] = withoutAnchor.split('?');
  return {
    path: path.startsWith('/') ? path : `/${path}`,
    query: new URLSearchParams(queryString),
    anchor
  };
}

function matchRoute(path) {
  for (const route of routes) {
    const match = path.match(route.pattern);
    if (match) {
      const params = {};
      (route.params || []).forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
      return { page: route.page, params };
    }
  }
  return { page: homePage, params: {} };
}

export function navigate(hashPath) {
  window.location.hash = hashPath;
}

let activeRenderId = 0;

async function renderRoute() {
  const renderId = ++activeRenderId;
  const app = document.querySelector('#app');
  const { path, query, anchor } = parseHash();
  const matched = matchRoute(path);
  const context = {
    path,
    query,
    anchor,
    params: matched.params,
    navigate
  };

  const html = await matched.page.render(context);
  if (renderId !== activeRenderId) return;

  const updateDom = () => {
    app.innerHTML = `
      ${renderHeader(path)}
      <main class="page-shell" id="mainContent" tabindex="-1">${html}</main>
      ${renderFooter()}
    `;
  };

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !prefersReduced && app.childElementCount > 0) {
    const transition = document.startViewTransition(updateDom);
    await transition.updateCallbackDone;
    transition.finished.finally(() => {
      const heading = document.querySelector('#mainContent h1') || document.querySelector('#mainContent');
      heading?.focus?.({ preventScroll: true });
    });
  } else {
    updateDom();
  }

  bindHeaderActions();
  await matched.page.mount?.(context);
  if (renderId !== activeRenderId) return;
  refreshIcons();

  if (anchor) {
    requestAnimationFrame(() => {
      document.getElementById(anchor)?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
    });
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

export function startRouter() {
  window.addEventListener('hashchange', renderRoute);
  if (!window.location.hash) {
    window.location.hash = '#/';
    return;
  }
  renderRoute();
}
