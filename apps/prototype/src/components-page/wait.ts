/** Stands in for the server on this page: long enough to see what happens while work is running. */
export const wait = () => new Promise<void>((done) => setTimeout(done, 1200));
