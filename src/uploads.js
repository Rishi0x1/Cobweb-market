// Where uploaded files live, and how we recognise what kind of file they really are.

const fs = require('node:fs');
const path = require('node:path');

// Outside src/, so uploaded files are never mixed in with the app's own code.
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');

fs.mkdirSync(AVATARS_DIR, { recursive: true });

// The first bytes of a file ("magic bytes") say what format it is, whatever
// its name claims. A file name and the Content-Type header are both chosen by
// whoever uploads the file, so neither can be trusted.
const IMAGE_SIGNATURES = [
  // Every PNG file starts with these 8 bytes.
  { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], extension: 'png' },
  // Every JPEG file starts with these 3 bytes.
  { bytes: [0xff, 0xd8, 0xff], extension: 'jpg' },
];

// Returns 'png', 'jpg' or null.
function detectImageType(buffer) {
  for (const signature of IMAGE_SIGNATURES) {
    const matches = signature.bytes.every((byte, index) => buffer[index] === byte);
    if (matches) {
      return signature.extension;
    }
  }
  return null;
}

module.exports = { UPLOADS_DIR, AVATARS_DIR, detectImageType };
