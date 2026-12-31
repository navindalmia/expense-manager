import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface Lockfile {
  packages: Record<string, { version?: string }>;
}

const backendRoot = join(__dirname, '../../..');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(backendRoot, file), 'utf8')) as T;
}

function isAtLeast(version: string, floor: string): boolean {
  return version.localeCompare(floor, 'en', { numeric: true }) >= 0;
}

/** Every locked version of a package, including nested copies. */
function lockedVersions(name: string): string[] {
  const { packages } = readJson<Lockfile>('package-lock.json');
  return Object.entries(packages)
    .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
    .map(([, entry]) => entry.version ?? '0.0.0');
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|js)$/.test(entry.name) ? [path] : [];
  });
}

describe('backend dependency floors (issue #232)', () => {
  const manifest = readJson<Manifest>('package.json');
  const declared = { ...manifest.dependencies, ...manifest.devDependencies };

  it.each(['nodemailer', '@types/nodemailer'])('should neither declare nor lock %s', (name) => {
    expect(declared).not.toHaveProperty([name]);
    expect(lockedVersions(name)).toEqual([]);
  });

  it('should not import the removed mail package from src or prisma', () => {
    const usage = /(from\s+|require\(|import\(|jest\.mock\()\s*['"]nodemailer['"]/;
    const offenders = [join(backendRoot, 'src'), join(backendRoot, 'prisma')]
      .flatMap(sourceFiles)
      .filter((file) => usage.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it.each([
    ['zod', '4.6.6'],
    ['body-parser', '2.4.0'],
  ])('should lock every copy of %s at %s or later', (name, floor) => {
    const versions = lockedVersions(name);
    expect(versions.length).toBeGreaterThan(0);
    expect(versions.filter((version) => !isAtLeast(version, floor))).toEqual([]);
  });

  it('should keep body-parser as a transitive dependency only', () => {
    expect(declared).not.toHaveProperty(['body-parser']);
  });
});
