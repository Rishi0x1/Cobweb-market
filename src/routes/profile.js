// The profile page: change email and upload an avatar. Mounted at /profile
// behind requireLogin in app.js, so req.user is always set here.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { formToken, requireFormToken } = require('../middleware/csrf');

const db = require('../db');
const { AVATARS_DIR, detectImageType } = require('../uploads');
const { field, isValidEmail } = require('../utils/validation');
const { isVulnerable } = require('../middleware/challenges');
const { sendBotVisit } = require('../bot');
const { guardedGet, LabGuardError } = require('../lab-guard');
const { IMAGE_CDN_ORIGIN, sendFlagToInternalApi } = require('../lab-services');

const router = express.Router();

const MAX_AVATAR_BYTES = 1024 * 1024;

const findAvatar = db.prepare('SELECT avatar_filename FROM users WHERE id = ?');
const updateEmail = db.prepare('UPDATE users SET email = ? WHERE id = ?');
const updateAvatar = db.prepare('UPDATE users SET avatar_filename = ? WHERE id = ?');

// memoryStorage keeps the upload in memory instead of writing it to disk.
// That way a file is only ever saved after it has passed every check below,
// so a rejected file never touches the disk at all.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    // multer stops reading and reports an error as soon as a file goes past
    // this, so a huge upload can't fill up the server's memory.
    fileSize: MAX_AVATAR_BYTES,
    files: 1,
    fields: 1, // The hidden CSRF token travels alongside the file.
    fieldSize: 128,
  },
});

// A lab guard that stays on in both modes: it removes any folder part from an
// uploaded file's name, so "../../src/app.js" becomes "app.js" and a file can
// only ever land inside uploads/avatars. Both kinds of slash are removed,
// because Windows accepts either. Names starting with a dot are refused too,
// because they'd be hidden files that the server doesn't serve.
function keepOnlyFileName(originalName) {
  const name = originalName.split(/[\\/]/).pop();
  if (!name || name.startsWith('.') || name.length > 100 || /[\x00-\x1f]/.test(name)) {
    return null;
  }
  return name;
}

// Points the user at their new avatar file and deletes the old one.
function replaceAvatar(userId, filename) {
  const { avatar_filename: oldFilename } = findAvatar.get(userId);
  updateAvatar.run(filename, userId);

  if (oldFilename && oldFilename !== filename) {
    // basename() keeps only the last part of the name, so even a bad value
    // in the database can't point this delete outside the avatars folder.
    fs.rmSync(path.join(AVATARS_DIR, path.basename(oldFilename)), { force: true });
  }
}

function renderProfile(req, res, { status = 200, errors = [], saved = null, values = {}, fetched = null } = {}) {
  const { avatar_filename: avatarFilename } = findAvatar.get(req.user.id);
  res.status(status).render('profile', {
    title: 'Your profile',
    csrfToken: formToken(req),
    avatarFilename,
    errors,
    saved,
    values,
    // What the server got back from an avatar link, shown in vulnerable mode only.
    fetched,
    exampleImageUrl: `${IMAGE_CDN_ORIGIN}/avatars/web.png`,
  });
}

router.get('/', (req, res) => {
  // ?saved= only chooses which fixed message to show. Its text is never
  // displayed, so it can't be used to put words on the page.
  const saved = ['email', 'avatar'].includes(req.query.saved) ? req.query.saved : null;
  renderProfile(req, res, { saved });
});

router.post('/email', requireFormToken, (req, res) => {
  const email = field(req.body, 'email');

  if (!isValidEmail(email)) {
    return renderProfile(req, res, { status: 400, errors: ['Enter a valid email address.'], values: { email } });
  }

  try {
    // The id comes from the login token, never from the form, so you can
    // only ever change your own email.
    updateEmail.run(email, req.user.id);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return renderProfile(req, res, { status: 400, errors: ['That email is already in use.'], values: { email } });
    }
    throw err;
  }

  res.redirect('/profile?saved=email');
});

router.post('/avatar', (req, res, next) => {
  // Calling multer by hand, rather than as route middleware, lets us turn its
  // errors (such as "file too large") into a friendly message on the page.
  upload.single('avatar')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'Avatars can be at most 1 MB.'
        : 'Upload one image file using the form.';
      return renderProfile(req, res, { status: 400, errors: [message] });
    }
    if (err) {
      return next(err);
    }

    // Multer must parse the multipart fields before we can check the token.
    next();
  });
}, requireFormToken, (req, res) => {
  if (!req.file) {
    return renderProfile(req, res, { status: 400, errors: ['Choose an image to upload.'] });
  }

  let filename;

  if (isVulnerable('upload-avatar')) {
    // VULNERABLE: the only check is that the uploader's file name contains
    // ".png" somewhere. The uploader chooses the name, so "avatar.png.html"
    // passes, and the file's contents are never looked at.
    if (!req.file.originalname.toLowerCase().includes('.png')) {
      return renderProfile(req, res, { status: 400, errors: ['Avatars must be .png files.'] });
    }

    // VULNERABLE: the uploader's own file name is kept, extension and all.
    // The extension decides the Content-Type the file is served with, so
    // the uploader decides whether the browser treats it as an image or a page.
    filename = keepOnlyFileName(req.file.originalname);
    if (!filename) {
      return renderProfile(req, res, { status: 400, errors: ['That file name is not allowed.'] });
    }
    fs.writeFileSync(path.join(AVATARS_DIR, filename), req.file.buffer);
  } else {
    // SECURE: the only check that matters: what the file's own bytes say it
    // is. req.file.originalname and req.file.mimetype are ignored
    // completely, because the uploader chooses both.
    const extension = detectImageType(req.file.buffer);
    if (!extension) {
      return renderProfile(req, res, { status: 400, errors: ['Avatars must be PNG or JPEG images.'] });
    }

    // SECURE: a random name we choose ourselves, with the extension that
    // matches what the file really is. The uploader's file name never
    // reaches the disk, so it can't pick an extension like .html or .svg,
    // overwrite another file, or contain "../" to escape the folder.
    filename = `${crypto.randomBytes(16).toString('hex')}.${extension}`;
    // flag 'wx' refuses to overwrite a file, just in case a name ever repeats.
    fs.writeFileSync(path.join(AVATARS_DIR, filename), req.file.buffer, { flag: 'wx' });
  }

  replaceAvatar(req.user.id, filename);

  // The admin "reviews" every new avatar by opening the file itself, carrying
  // the upload-avatar flag in a readable cookie. This happens in both modes.
  sendBotVisit(`/uploads/avatars/${encodeURIComponent(filename)}`, 'upload-avatar')
    .catch((botErr) => console.error(botErr));

  res.redirect('/profile?saved=avatar');
});

const MAX_LINK_LENGTH = 2000;
// How much of a non-image reply the vulnerable version shows.
const MAX_SHOWN_CHARACTERS = 2000;

// Import an avatar from a link: the server fetches the image itself.
router.post('/avatar-url', requireFormToken, async (req, res) => {
  const link = field(req.body, 'url').slice(0, MAX_LINK_LENGTH);
  const values = { url: link };

  if (isVulnerable('ssrf-avatar')) {
    // VULNERABLE: the only check is that it looks like a web link. Which host
    // and port it points at is never considered, so the player decides where
    // the SERVER sends a request, including places only the server can reach.
    if (!/^https?:\/\//i.test(link)) {
      return renderProfile(req, res, { status: 400, errors: ['Enter a link starting with http:// or https://'], values });
    }
  } else {
    // SECURE: the link must point at our image CDN and nowhere else.
    // Comparing the parsed origin (scheme + host + port) rather than the text
    // means tricks like "http://cdn.example@internal/" or
    // "http://cdn.example.internal/" don't match.
    let origin = null;
    try {
      origin = new URL(link).origin;
    } catch {
      // Not a URL at all; origin stays null.
    }
    if (origin !== IMAGE_CDN_ORIGIN) {
      return renderProfile(req, res, {
        status: 400,
        errors: [`Avatars can only be imported from our image CDN (${IMAGE_CDN_ORIGIN}).`],
        values,
      });
    }
  }

  await sendFlagToInternalApi();

  // Both versions fetch through the lab guard, which only ever connects to
  // addresses inside the lab (never the internet or 169.254.169.254).
  let response;
  try {
    response = await guardedGet(link);
  } catch (err) {
    if (err instanceof LabGuardError) {
      return renderProfile(req, res, { status: 400, errors: [err.message], values });
    }
    // VULNERABLE: the exact network error ("connection refused", "timed out")
    // tells an attacker whether something is listening on that host and
    // port, which is enough to map an internal network one port at a time.
    // SECURE: one vague message, whatever went wrong.
    const message = isVulnerable('ssrf-avatar')
      ? `Could not fetch that link: ${err.code || err.message}`
      : 'Could not fetch that image.';
    return renderProfile(req, res, { status: 400, errors: [message], values });
  }

  // Whatever came back must really be an image, in both versions.
  const extension = response.status === 200 ? detectImageType(response.body) : null;
  if (!extension) {
    if (isVulnerable('ssrf-avatar')) {
      // VULNERABLE: "helpfully" shows what the server got back. This turns
      // a blind request into a full read of any internal page.
      return renderProfile(req, res, {
        status: 400,
        errors: ["That link didn't return a PNG or JPEG image."],
        values,
        fetched: {
          status: response.status,
          contentType: response.contentType,
          text: response.body.toString('utf8').slice(0, MAX_SHOWN_CHARACTERS),
        },
      });
    }
    // SECURE: nothing about the reply is shown.
    return renderProfile(req, res, { status: 400, errors: ["That link didn't return a PNG or JPEG image."], values });
  }

  // From here it's the same as a safe upload: a random name and the
  // extension that matches the image's real type.
  const filename = `${crypto.randomBytes(16).toString('hex')}.${extension}`;
  fs.writeFileSync(path.join(AVATARS_DIR, filename), response.body, { flag: 'wx' });
  replaceAvatar(req.user.id, filename);

  res.redirect('/profile?saved=avatar');
});

module.exports = router;
