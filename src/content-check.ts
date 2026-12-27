import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { parse } from 'yaml';

const hidden = '[private repo]';

/**
 * Stops the build when a file in content/projects is not used, or when the repo name of a private Project
 * would be published. The build log is public too, so messages show `[private repo]` in place of the name.
 */
export function contentCheck(): AstroIntegration {
  let privateNames: RegExp | undefined;
  const hide = (text: string) => (privateNames ? text.replace(privateNames, hidden) : text);

  return {
    name: 'content-check',
    hooks: {
      // Before Astro reads the content, because its own messages quote file names.
      'astro:config:setup': async ({ command, config }) => {
        if (command !== 'build') return;
        const folder = fileURLToPath(new URL('content/projects/', config.root));
        const files = (await readdir(folder)).filter((file) => !file.startsWith('.'));
        const used = new Set<string>();
        const names = new Set<string>();
        for (const file of files.filter((file) => file.endsWith('.yaml'))) {
          let project;
          try {
            project = parse(await readFile(join(folder, file), 'utf8'));
          } catch {
            return; // Astro stops at this file next, and says which line is wrong.
          }
          used.add(file).add(project?.picture?.file);
          const name = !project?.showCodeLink && String(project?.repo ?? '').split('/').at(-1);
          if (name) names.add(name.replace(/[^\w-]/g, '\\$&'));
        }
        // Longest first, so that a name that starts with another one is hidden whole.
        if (names.size) privateNames = new RegExp([...names].sort((a, b) => b.length - a.length).join('|'), 'gi');

        for (const file of files) {
          if (hide(file) !== file)
            throw new Error(`content/projects/${hide(file)}: rename this file; its name contains the name of a private repo`);
        }
        for (const file of files) {
          if (!used.has(file))
            throw new Error(
              `content/projects/${file}: remove this file; it is neither a Project file (.yaml) nor a picture or video that a Project uses`,
            );
        }
      },

      'astro:build:done': async ({ dir }) => {
        for (const file of await readdir(dir, { recursive: true, withFileTypes: true })) {
          // One character per byte, so that pictures and videos are searched too.
          const body = file.isFile() ? await readFile(join(file.parentPath, file.name), 'latin1') : '';
          const shown = hide(body);
          if (shown === body && hide(file.name) === file.name) continue;
          const at = shown.indexOf(hidden);
          const near = shown.slice(Math.max(0, at - 60), at + 60).replace(/[^ -~]+/g, ' ');
          throw new Error(
            `The built ${hide(file.name)} contains the name of a private repo. Take it out of content/, near: ${near}`,
          );
        }
      },
    },
  };
}
