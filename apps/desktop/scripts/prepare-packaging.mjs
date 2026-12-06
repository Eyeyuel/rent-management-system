import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '../..');
const stageRoot = path.join(desktopDir, 'build-stage');
const stageBackendDir = path.join(stageRoot, 'backend');
const stagePrismaDir = path.join(stageRoot, 'prisma');

function findGeneratedDotPrisma(rootDir) {
  const direct = path.join(rootDir, 'node_modules', '.prisma');
  if (fs.existsSync(path.join(direct, 'client', 'schema.prisma'))) {
    return direct;
  }

  const pnpmDir = path.join(rootDir, 'node_modules', '.pnpm');
  if (fs.existsSync(pnpmDir)) {
    for (const entry of fs.readdirSync(pnpmDir)) {
      if (!entry.startsWith('@prisma+client')) {
        continue;
      }
      const candidate = path.join(pnpmDir, entry, 'node_modules', '.prisma');
      if (fs.existsSync(path.join(candidate, 'client', 'schema.prisma'))) {
        return candidate;
      }
    }
  }

  throw new Error(
    'Generated .prisma/client not found. Run "pnpm prisma:generate" before packaging.',
  );
}

function runPnpmDeploy(targetDir) {
  const isWin = process.platform === 'win32';
  const pnpmBin = isWin ? 'pnpm.cmd' : 'pnpm';
  const baseArgs = ['--filter', '@rent/backend', '--prod'];

  if (process.env.CI) {
    execFileSync(
      pnpmBin,
      [...baseArgs, '--config.node-linker=hoisted', 'deploy', '--legacy', targetDir],
      {
        cwd: repoRoot,
        stdio: 'inherit',
        shell: isWin,
      },
    );
    return;
  }

  try {
    execFileSync(pnpmBin, [...baseArgs, '--offline', 'deploy', '--legacy', targetDir], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: isWin,
    });
  } catch {
    execFileSync(pnpmBin, [...baseArgs, 'deploy', '--legacy', targetDir], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: isWin,
    });
  }
}

function copyMissingWorkspaceDeps(virtualNodeModulesDir, pkgEntryPath, topNodeModulesDir) {
  if (!fs.existsSync(virtualNodeModulesDir)) {
    return;
  }

  for (const depEntry of fs.readdirSync(virtualNodeModulesDir)) {
    if (depEntry.startsWith('.') || depEntry === '@rent') {
      continue;
    }

    const srcDepPath = path.join(virtualNodeModulesDir, depEntry);
    const depNames = depEntry.startsWith('@')
      ? fs.readdirSync(srcDepPath).map((scopedName) => `${depEntry}/${scopedName}`)
      : [depEntry];

    for (const depName of depNames) {
      const destTop = path.join(topNodeModulesDir, depName);
      const destLocal = path.join(pkgEntryPath, 'node_modules', depName);
      if (fs.existsSync(destTop) || fs.existsSync(destLocal)) {
        continue;
      }

      const realDep = fs.realpathSync(path.join(virtualNodeModulesDir, depName));
      fs.mkdirSync(path.dirname(destLocal), { recursive: true });
      fs.cpSync(realDep, destLocal, { recursive: true, dereference: true });
    }
  }
}

function materializeWorkspacePackages(nodeModulesDir) {
  const rentScopeDir = path.join(nodeModulesDir, '@rent');
  if (!fs.existsSync(rentScopeDir)) {
    return;
  }

  const resolvedNodeModulesDir = path.resolve(nodeModulesDir);

  for (const pkgName of fs.readdirSync(rentScopeDir)) {
    const entryPath = path.join(rentScopeDir, pkgName);
    const stat = fs.lstatSync(entryPath);
    if (!stat.isSymbolicLink()) {
      continue;
    }
    const realTarget = fs.realpathSync(entryPath);
    fs.rmSync(entryPath, { recursive: true, force: true });
    fs.cpSync(realTarget, entryPath, { recursive: true, dereference: true });

    if (realTarget.startsWith(`${resolvedNodeModulesDir}${path.sep}`)) {
      const virtualNodeModulesDir = path.resolve(realTarget, '../..');
      copyMissingWorkspaceDeps(virtualNodeModulesDir, entryPath, nodeModulesDir);
    }
  }
}

function verifyWorkspacePackageDeps(nodeModulesDir) {
  const rentScopeDir = path.join(nodeModulesDir, '@rent');
  if (!fs.existsSync(rentScopeDir)) {
    return;
  }

  for (const pkgName of fs.readdirSync(rentScopeDir)) {
    const entryPath = path.join(rentScopeDir, pkgName);
    const pkgJsonPath = path.join(entryPath, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) {
      continue;
    }
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    const deps = Object.keys(pkgJson.dependencies ?? {});
    for (const depName of deps) {
      const localDep = path.join(entryPath, 'node_modules', depName);
      const topDep = path.join(nodeModulesDir, depName);
      if (!fs.existsSync(localDep) && !fs.existsSync(topDep)) {
        throw new Error(
          `Missing runtime dependency "${depName}" for staged workspace package @rent/${pkgName}`,
        );
      }
    }
  }
}

function injectGeneratedPrisma(stageBackend, generatedDotPrisma) {
  const topLevelTarget = path.join(stageBackend, 'node_modules', '.prisma');
  fs.rmSync(topLevelTarget, { recursive: true, force: true });
  fs.cpSync(generatedDotPrisma, topLevelTarget, { recursive: true, dereference: true });

  const pnpmDir = path.join(stageBackend, 'node_modules', '.pnpm');
  if (!fs.existsSync(pnpmDir)) {
    return;
  }

  for (const entry of fs.readdirSync(pnpmDir)) {
    if (!entry.startsWith('@prisma+client')) {
      continue;
    }
    const virtualTarget = path.join(pnpmDir, entry, 'node_modules', '.prisma');
    fs.rmSync(virtualTarget, { recursive: true, force: true });
    fs.cpSync(generatedDotPrisma, virtualTarget, { recursive: true, dereference: true });
  }
}

function main() {
  const frontendDist = path.join(repoRoot, 'apps', 'frontend', 'dist', 'index.html');
  const backendDist = path.join(repoRoot, 'apps', 'backend', 'dist', 'main.js');
  const desktopDist = path.join(desktopDir, 'dist', 'main', 'main.cjs');

  for (const requiredFile of [frontendDist, backendDist, desktopDist]) {
    if (!fs.existsSync(requiredFile)) {
      throw new Error(`Missing build artifact: ${requiredFile}. Run "pnpm build" first.`);
    }
  }

  const generatedDotPrisma = findGeneratedDotPrisma(repoRoot);

  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageRoot, { recursive: true });

  runPnpmDeploy(stageBackendDir);

  fs.rmSync(path.join(stageBackendDir, 'dist'), { recursive: true, force: true });
  fs.cpSync(path.join(repoRoot, 'apps', 'backend', 'dist'), path.join(stageBackendDir, 'dist'), {
    recursive: true,
    dereference: true,
  });

  for (const trimEntry of [
    'apps',
    'src',
    'test',
    'tsconfig.json',
    'tsconfig.build.json',
    'tsconfig.build.tsbuildinfo',
    'vitest.config.ts',
    'vitest.config.e2e.ts',
    '.oxlintrc.json',
    'nest-cli.json',
    'README.md',
    'AGENTS.md',
    '.gitattributes',
  ]) {
    fs.rmSync(path.join(stageBackendDir, trimEntry), { recursive: true, force: true });
  }

  const stageNodeModulesDir = path.join(stageBackendDir, 'node_modules');
  materializeWorkspacePackages(stageNodeModulesDir);
  verifyWorkspacePackageDeps(stageNodeModulesDir);
  injectGeneratedPrisma(stageBackendDir, generatedDotPrisma);

  fs.mkdirSync(stagePrismaDir, { recursive: true });
  fs.copyFileSync(
    path.join(repoRoot, 'prisma', 'schema.prisma'),
    path.join(stagePrismaDir, 'schema.prisma'),
  );
  fs.cpSync(path.join(repoRoot, 'prisma', 'migrations'), path.join(stagePrismaDir, 'migrations'), {
    recursive: true,
  });

  console.log(`Prepared packaging stage at ${stageRoot}`);
}

main();
