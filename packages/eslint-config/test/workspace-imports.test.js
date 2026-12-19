import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { workspaceImports } from '../workspace-imports.js';

RuleTester.describe = describe;
RuleTester.it = it;

const root = mkdtempSync(path.join(tmpdir(), 'workspace-imports-'));
after(() => rmSync(root, { recursive: true }));
const write = (file, body) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), typeof body === 'string' ? body : JSON.stringify(body));
};
write('pnpm-workspace.yaml', 'packages: []\n');
write('src/package.json', { name: 'weavdash' });
write('apps/prm/package.json', {
    name: '@weavdash/prm',
    dependencies: { '@weavdash/ui': 'workspace:*', '@weavdash/web': 'workspace:*' },
});
write('apps/web/package.json', { name: '@weavdash/web' });
write('packages/ui/package.json', {
    name: '@weavdash/ui',
    exports: { './button': './src/button.tsx', './icons/*': './src/icons/*.tsx' },
});

const prm = path.join(root, 'apps/prm/src/routes/home.tsx');
const web = path.join(root, 'apps/web/app/page.tsx');
const ui = path.join(root, 'packages/ui/src/button.tsx');
const invalid = (filename, code, messageId) => ({
    name: `${messageId}: ${code}`,
    filename,
    code,
    errors: [{ messageId }],
});

new RuleTester({ languageOptions: { parser: tseslint.parser } }).run('workspace-imports', workspaceImports, {
    valid: [
        { filename: prm, code: "import { Button } from '@weavdash/ui/button';" },
        { filename: prm, code: "import { Plus } from '@weavdash/ui/icons/plus';" },
        { filename: prm, code: "import { http } from '../lib/http';" },
        { filename: prm, code: "import react from 'react'; import x from '@other/ui/src/x';" },
        { filename: prm, code: 'import(name); require(name);' },
        { filename: ui, code: "export * from './lib/cn';" },
        { filename: ui, code: "import { Button } from '@weavdash/ui/button';" },
    ],
    invalid: [
        // Apps are never imported: not by another app, even a declared one, and not by a package.
        invalid(prm, "import page from '@weavdash/web/page';", 'app'),
        invalid(ui, "import { router } from '@weavdash/prm';", 'app'),
        // Relative paths stay inside their package, whichever syntax is used.
        invalid(prm, "import page from '../../../web/app/page';", 'outside'),
        invalid(prm, "export { Button } from '../../../../packages/ui/src/button';", 'outside'),
        invalid(prm, "export * from '../../../../packages/ui/src/button';", 'outside'),
        invalid(prm, "const x = import('../../../web/app/page');", 'outside'),
        invalid(prm, "const x = require('../../../web/app/page');", 'outside'),
        invalid(prm, "type X = import('../../../web/app/page').X;", 'outside'),
        invalid(ui, "import { router } from '../../../apps/prm/src/router';", 'outside'),
        // The Laravel and Vue application stays outside the workspace.
        invalid(prm, "import { money } from '../../../../src/resources/js/money';", 'outside'),
        // Internal packages are declared and used through their exports.
        invalid(web, "import { Button } from '@weavdash/ui/button';", 'undeclared'),
        invalid(prm, "import { Button } from '@weavdash/ui';", 'hidden'),
        invalid(prm, "import { Button } from '@weavdash/ui/src/button';", 'hidden'),
    ],
});
