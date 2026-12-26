import { expect, test } from '@playwright/test';
import { buildSite, sampleProject } from './site.ts';

for (const [problem, status] of [
  ['missing', undefined],
  ['misspelled', 'Bilding'],
]) {
  test(`a ${problem} Status stops the build and names the file and the field`, async () => {
    const { ok, output } = await buildSite({
      projects: { good: sampleProject(), 'broken-one': sampleProject({ status }) },
    });
    expect(ok).toBe(false);
    expect(output).toContain('broken-one.yaml');
    expect(output).toMatch(/^\s*status: /m);
  });
}
