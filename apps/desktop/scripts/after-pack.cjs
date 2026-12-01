const fs = require('node:fs');
const path = require('node:path');

function copyTreeWindowsSafe(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const stat = fs.lstatSync(srcPath);

    if (stat.isSymbolicLink()) {
      const linkTarget = fs.readlinkSync(srcPath);
      const resolvedTarget = path.resolve(path.dirname(srcPath), linkTarget);
      const targetIsDir =
        fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).isDirectory();
      try {
        fs.symlinkSync(linkTarget, destPath, targetIsDir ? 'dir' : 'file');
      } catch (err) {
        if (err && err.code === 'EPERM' && targetIsDir) {
          fs.symlinkSync(resolvedTarget, destPath, 'junction');
        } else if (err && err.code === 'EPERM') {
          fs.copyFileSync(resolvedTarget, destPath);
        } else {
          throw err;
        }
      }
    } else if (stat.isDirectory()) {
      copyTreeWindowsSafe(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Copies the staged backend production node_modules into the packaged app's
 * resources directory so electron-builder never strips .prisma, .pnpm, or runtime deps.
 */
exports.default = async function afterPack(context) {
  const desktopDir = path.resolve(__dirname, '..');
  const stagedNodeModules = path.join(desktopDir, 'build-stage', 'backend', 'node_modules');

  if (!fs.existsSync(stagedNodeModules)) {
    throw new Error(`Missing staged backend node_modules at ${stagedNodeModules}`);
  }

  const resourcesDir =
    context.electronPlatformName === 'darwin'
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          'Contents',
          'Resources',
        )
      : path.join(context.appOutDir, 'resources');

  const targetNodeModules = path.join(resourcesDir, 'backend', 'node_modules');
  fs.rmSync(targetNodeModules, { recursive: true, force: true });

  if (context.electronPlatformName === 'win32') {
    copyTreeWindowsSafe(stagedNodeModules, targetNodeModules);
  } else {
    fs.mkdirSync(path.dirname(targetNodeModules), { recursive: true });
    fs.cpSync(stagedNodeModules, targetNodeModules, {
      recursive: true,
      verbatimSymlinks: true,
    });
  }

  console.log(`Copied backend runtime dependencies to ${targetNodeModules}`);
};
