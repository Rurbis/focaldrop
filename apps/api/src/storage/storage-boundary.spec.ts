import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';

// The storage module is the only door to R2 (#118). These checks fail when
// another place starts signing requests or reading the R2 secret.
const root = fileURLToPath(new URL('../../../../', import.meta.url));

describe('storage boundary', () => {
  // Exercise the actual root config: removing its restriction must break this test.
  const eslint = new ESLint({ cwd: root, overrideConfig: [tseslint.configs.disableTypeChecked] });

  async function restrictedImports(filePath: string) {
    const [result] = await eslint.lintText("import { AwsClient } from 'aws4fetch';\n", {
      filePath,
    });
    return (result?.messages ?? []).filter((message) => message.ruleId === 'no-restricted-imports');
  }

  it.each([
    'apps/api/src/tenancy/tenancy.service.ts',
    'apps/api/src/config/env.ts',
    'apps/web/src/lib/upload.ts',
  ])('refuses aws4fetch in %s', async (filePath) => {
    expect(await restrictedImports(filePath)).toHaveLength(1);
  });

  it('allows aws4fetch inside the storage module', async () => {
    expect(await restrictedImports('apps/api/src/storage/r2-object-storage.ts')).toEqual([]);
  });

  it('reads the R2 secret only in the env schema and the storage module', () => {
    const allowed = new Set(['apps/api/src/config/env.ts']);
    const readers = sourceFiles(join(root, 'apps'))
      .map((file) => relative(root, file).replaceAll('\\', '/'))
      .filter((file) => !file.startsWith('apps/api/src/storage/') && !allowed.has(file))
      .filter((file) => readFileSync(join(root, file), 'utf8').includes('R2_SECRET_ACCESS_KEY'));

    expect(readers).toEqual([]);
  });
});

/** Source files, skipping tests (they hold fake values) and build output. */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return ['node_modules', 'dist', '.next', '.open-next', '.wrangler', 'test', 'e2e'].includes(
        entry.name,
      )
        ? []
        : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(spec|e2e-spec|integration-spec)\.ts$/.test(entry.name)
      ? [path]
      : [];
  });
}
