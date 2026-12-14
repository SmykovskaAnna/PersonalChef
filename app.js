const views = new Map(
  Array.from(document.querySelectorAll('main > section'), (section) => [section.id, section]),
);
const navigationLinks = document.querySelectorAll('.navigation a');

// Store the current view in the URL so links and browser history work normally.
function showView({ moveFocus = false } = {}) {
  const requestedId = window.location.hash.slice(1);
  const activeView = views.get(requestedId) ?? views.get('recipes');

  for (const view of views.values()) {
    view.hidden = view !== activeView;
  }

  for (const link of navigationLinks) {
    if (link.hash === `#${activeView.id}`) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  if (moveFocus) {
    activeView.querySelector('h1').focus();
  }
}

window.addEventListener('hashchange', () => showView({ moveFocus: true }));
showView();