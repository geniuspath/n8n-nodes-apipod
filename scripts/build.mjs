import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(rootDir, 'dist');

rmSync(distDir, { recursive: true, force: true });

const tscBin = resolve(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsc.cmd' : 'tsc',
);

execFileSync(tscBin, ['-p', 'tsconfig.json'], {
  cwd: rootDir,
  stdio: 'inherit',
});

const staticAssets = [
  ['credentials/apipod.svg', 'dist/credentials/apipod.svg'],
  ['credentials/apipod.dark.svg', 'dist/credentials/apipod.dark.svg'],
  ['nodes/ApiPod/apipod.svg', 'dist/nodes/ApiPod/apipod.svg'],
  ['nodes/ApiPod/apipod.dark.svg', 'dist/nodes/ApiPod/apipod.dark.svg'],
  ['nodes/ApiPod/ApiPod.node.json', 'dist/nodes/ApiPod/ApiPod.node.json'],
];

for (const [srcRel, dstRel] of staticAssets) {
  const dstPath = resolve(rootDir, dstRel);
  mkdirSync(dirname(dstPath), { recursive: true });
  copyFileSync(resolve(rootDir, srcRel), dstPath);
}
