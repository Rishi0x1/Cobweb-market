// CMD can switch to C:\Windows before an npm script starts in WSL. The
// package scripts load this file relative to npm_package_json, which survives
// that switch. Use the location of this file for all subsequent paths.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.dirname(__dirname);
const commands = {
  start: ['src/server.js'],
  dev: ['--watch', 'src/server.js'],
  seed: ['src/db/seed.js'],
  bot: ['services/bot/server.js'],
  lab: ['services/internal-api/server.js'],
};

function run(task) {
  if (!Object.hasOwn(commands, task)) throw new Error('Unknown Cobweb command');
  const wsl = /^\\\\(?:wsl\.localhost|wsl\$)\\([^\\]+)\\(.+)$/i.exec(root);
  let result;
  if (process.platform === 'win32' && wsl) {
    const [, distro, folder] = wsl;
    console.log('Windows npm detected. Starting Cobweb inside ' + distro + '.');
    // Pass paths as separate arguments so spaces and shell characters are safe.
    result = spawnSync('wsl.exe', [
      '--distribution', distro, '--cd', '/' + folder.replaceAll('\\', '/'),
      '--exec', 'node', 'src/run.js', task,
    ], { stdio: 'inherit' });
  } else {
    if (Number(process.versions.node.split('.')[0]) < 24) {
      console.error('Cobweb Market requires Node.js 24 or newer in this environment.');
      return 1;
    }
    if (['start', 'dev', 'seed'].includes(task)) {
      try {
        for (const name of Object.keys(require('../package.json').dependencies)) {
          require.resolve(name);
        }
      } catch {
        console.error('Missing project dependencies. Run npm ci --ignore-scripts in the project folder first.');
        return 1;
      }
    }
    result = spawnSync(process.execPath, commands[task], { cwd: root, stdio: 'inherit' });
  }
  if (result.error) console.error(result.error.message);
  return result.status ?? 1;
}

process.exitCode = run(process.env.npm_lifecycle_event || process.argv[2]);
