#!/usr/bin/env python3
"""Keep skipped source symlinks restricted to relative links onto listed content in the checkout."""
import os
from pathlib import Path
import tempfile
import sys
import unittest

sys.dont_write_bytecode = True
from source_links import reviewed_symlink


class SourceLinkTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.outside = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name) / 'repo'
        (self.root / 'shared/skill').mkdir(parents=True)
        (self.root / 'shared/skill/SKILL.md').write_text('listed\n')
        (self.root / 'tools').mkdir()
        (self.root / 'ignored.env').write_text('not listed\n')
        (Path(self.outside.name) / 'secret.txt').write_text('outside\n')
        (self.root / '.git').mkdir()
        (self.root / '.git/config').write_text('not listed\n')
        # Outside the checkout, a link that points back into it.
        os.symlink(self.root / 'shared/skill', Path(self.outside.name) / 'back')
        self.listed = {Path('shared/skill/SKILL.md')}

    def tearDown(self):
        self.directory.cleanup()
        self.outside.cleanup()

    def link(self, name, text):
        path = self.root / 'tools' / name
        os.symlink(text, path)
        relative = path.relative_to(self.root)
        self.listed.add(relative)
        return relative

    def test_regular_files_are_not_symlinks(self):
        self.assertFalse(reviewed_symlink(self.root, Path('shared/skill/SKILL.md'), self.listed))

    def test_relative_links_to_listed_folders_and_files_are_skipped(self):
        folder = self.link('skill', '../shared/skill')
        file = self.link('skill.md', '../shared/skill/SKILL.md')
        for relative in [folder, file]:
            with self.subTest(relative=relative):
                self.assertTrue(reviewed_symlink(self.root, relative, self.listed))

    def test_other_links_must_be_reviewed(self):
        cases = {
            'outside': os.path.relpath(Path(self.outside.name) / 'secret.txt', self.root / 'tools'),
            'absolute': str(self.root / 'shared/skill'),
            'ignored': '../ignored.env',
            'empty-folder': '.',
            'root': '..',
            'missing': '../shared/missing',
            'loop': 'loop',
            'git': '../.git',
            'out-and-back': os.path.relpath(Path(self.outside.name) / 'back', self.root / 'tools'),
        }
        os.symlink('../shared/skill', self.root / 'hop')
        cases['through-link'] = '../hop'
        cases['link-to-link'] = 'skill-direct'
        self.link('skill-direct', '../shared/skill')
        for name, text in cases.items():
            relative = self.link(name, text)
            with self.subTest(name=name), self.assertRaisesRegex(RuntimeError, 'Review source symlink'):
                reviewed_symlink(self.root, relative, self.listed)


if __name__ == '__main__':
    unittest.main()
