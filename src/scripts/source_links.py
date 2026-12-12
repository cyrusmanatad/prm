"""Decide which symlinks in the reviewable source tree are safe to skip.

The secret scan and clean-setup copy only regular files from the Git listing. A
symlink is skipped (not followed) only when it is a relative link whose written
path stays inside the checkout, passes through no other link, and ends at a
listed file or a folder holding listed files: that content is then copied and
scanned at its real path. Any other symlink, such as one pointing outside the
checkout or out and back, to another link, to an ignored file or in a loop, is
refused. Skipped links are not recreated in the copy.
"""
import os
from pathlib import Path


def reviewed_symlink(root: Path, relative: Path, listed: set[Path]) -> bool:
    """True when root/relative is a symlink the copy may skip; raises when it must be reviewed."""
    link = root / relative
    if not link.is_symlink():
        return False
    text = os.readlink(link)
    try:
        if os.path.isabs(text):
            raise ValueError('absolute link')
        base = root.resolve()
        target = link.resolve(strict=True).relative_to(base)
        # The written path must be the real path: no hop outside the checkout or through another link.
        if Path(os.path.normpath(base / relative.parent / text)) != base / target:
            raise ValueError('indirect link')
    except (OSError, RuntimeError, ValueError):
        raise RuntimeError(f'Review source symlink: {relative}') from None
    # Only regular listed files count, so a link onto a folder of other links is still refused.
    files = {path for path in listed if not (root / path).is_symlink() and (root / path).is_file()}
    holders = {parent for path in files for parent in path.parents} - {Path('.')}
    if target in files or target in holders:
        return True
    raise RuntimeError(f'Review source symlink: {relative}')
