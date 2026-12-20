// The profile page: change email and upload an avatar. Mounted at /profile
// behind requireLogin in app.js, so req.user is always set here.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');

const db = require('../db');
const { AVATARS_DIR, detectImageType } = require('../uploads');
const { field, isValidEmail } = require('../utils/validation');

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
    fields: 0,
  },
});

function renderProfile(req, res, { status = 200, errors = [], saved = null, values = {} } = {}) {
  const { avatar_filename: avatarFilename } = findAvatar.get(req.user.id);
  res.status(status).render('profile', {
    title: 'Your profile',
    avatarFilename,
    errors,
    saved,
    values,
  });
}

router.get('/', (req, res) => {
  // ?saved= only chooses which fixed message to show. Its text is never
  // displayed, so it can't be used to put words on the page.
  const saved = ['email', 'avatar'].includes(req.query.saved) ? req.query.saved : null;
  renderProfile(req, res, { saved });
});

router.post('/email', (req, res) => {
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

    if (!req.file) {
      return renderProfile(req, res, { status: 400, errors: ['Choose an image to upload.'] });
    }

    // The only check that matters: what the file's own bytes say it is.
    // req.file.originalname and req.file.mimetype are ignored completely,
    // because the uploader chooses both.
    const extension = detectImageType(req.file.buffer);
    if (!extension) {
      return renderProfile(req, res, { status: 400, errors: ['Avatars must be PNG or JPEG images.'] });
    }

    // A random name we choose ourselves. The uploader's file name never
    // reaches the disk, so it can't contain "../" to escape the folder,
    // overwrite another file, or pick an extension like .html.
    const filename = `${crypto.randomBytes(16).toString('hex')}.${extension}`;
    // flag 'wx' refuses to overwrite a file, just in case a name ever repeats.
    fs.writeFileSync(path.join(AVATARS_DIR, filename), req.file.buffer, { flag: 'wx' });

    const { avatar_filename: oldFilename } = findAvatar.get(req.user.id);
    updateAvatar.run(filename, req.user.id);

    if (oldFilename) {
      // basename() keeps only the last part of the name, so even a bad value
      // in the database can't point this delete outside the avatars folder.
      fs.rmSync(path.join(AVATARS_DIR, path.basename(oldFilename)), { force: true });
    }

    res.redirect('/profile?saved=avatar');
  });
});

module.exports = router;
