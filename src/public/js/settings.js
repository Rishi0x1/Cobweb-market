// Sends the settings form to the server as JSON instead of a normal form post.
(function () {
  const form = document.getElementById('settings-form');
  const result = document.getElementById('settings-result');

  form.addEventListener('submit', async (event) => {
    // Stop the browser's normal form submission; we send it ourselves.
    event.preventDefault();

    const settings = {
      theme: form.theme.value,
      language: form.language.value,
      notifications: form.notifications.checked,
    };

    const response = await fetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await response.json();

    // textContent, so nothing in the reply is ever treated as HTML.
    result.textContent = data.ok ? 'Settings saved.' : `Not saved: ${data.error}`;
  });
})();
