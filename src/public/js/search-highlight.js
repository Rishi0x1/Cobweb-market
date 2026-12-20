// Shows a "Highlighting: ..." banner on the search page for links such as
// /search?q=silk#highlight=silk, so someone sharing a search can point out a word.
//
// This file runs in the visitor's browser, not on the server. The part of the
// URL after # (the fragment) is never sent to the server at all, so the server
// can't escape it, log it or even see it. Whatever this script does with it
// is the only thing that decides whether it's safe.

// The function wrapper keeps these names out of the page's global variables.
(function () {
  const page = document.getElementById('search-page');
  const banner = document.getElementById('highlight-banner');
  if (!page || !banner) {
    return;
  }

  // The server writes the current mode of the xss-dom challenge into the page,
  // because this script can't ask the database itself.
  const mode = page.dataset.highlightMode;

  function readHighlightTerm() {
    // location.hash is the fragment, for example "#highlight=silk".
    // URLSearchParams understands key=value pairs and decodes %20 and similar.
    const params = new URLSearchParams(location.hash.slice(1));
    return params.get('highlight');
  }

  function showBanner() {
    const term = readHighlightTerm();
    if (!term) {
      banner.hidden = true;
      return;
    }

    if (mode === 'vulnerable') {
      // VULNERABLE: innerHTML parses the string as HTML. The term comes from
      // the URL, which anyone can write and send to someone else, so any tags
      // in it become real elements on this page, with real event handlers.
      // The URL is the source; innerHTML is the sink.
      banner.innerHTML = 'Highlighting: <strong>' + term + '</strong>';
    } else {
      // SECURE: the elements are built in code, and the term goes in with
      // textContent, which only ever sets text. The browser never reads it as
      // HTML, so "<img ...>" is shown as those characters.
      banner.textContent = 'Highlighting: ';
      const strong = document.createElement('strong');
      strong.textContent = term;
      banner.appendChild(strong);
    }

    banner.hidden = false;
  }

  showBanner();
  // Changing only the fragment doesn't reload the page, so listen for it too.
  window.addEventListener('hashchange', showBanner);
})();
