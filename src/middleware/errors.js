// Runs when no route matched the request.
function notFound(req, res) {
  res.status(404).render('error', {
    title: 'Page not found',
    message: "We couldn't find that page.",
  });
}

// Express treats a middleware function with exactly four parameters as an
// error handler, so `next` has to stay in the list even when it isn't used.
function errorHandler(err, req, res, next) {
  // The full error, including the stack trace, only goes to the server's log.
  // Visitors get a generic message, because stack traces reveal file paths,
  // library versions and code structure that help an attacker.
  console.error(err);

  // If part of the response was already sent, we can't send an error page.
  // Express's built-in handler will close the connection instead.
  if (res.headersSent) {
    return next(err);
  }

  // Some errors are the client's fault and carry a 4xx status, such as a
  // malformed URL. Keep those. Everything else is our fault, so it's a 500.
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;

  res.status(status).render('error', {
    title: 'Something went wrong',
    message: status === 500
      ? 'Something went wrong on our side. Please try again.'
      : 'The request could not be processed.',
  });
}

module.exports = { notFound, errorHandler };
