const IN_WORKSPACE = /^\/w\/([^/]+)/;

/** The workspace that an address names, or null. `Session.start` ignores an ID that is malformed. */
export const workspaceInAddress = (pathname: string): string | null => IN_WORKSPACE.exec(pathname)?.[1] ?? null;
