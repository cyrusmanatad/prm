/** The fields that two versions of a form do not agree on. */
export const sameFields = <Form extends object>(a: Form, b: Form) =>
    (Object.keys(a) as (keyof Form)[]).every((key) => a[key] === b[key]);

/**
 * Someone else saved first. Fields that were not touched take the latest value, the others keep what was typed.
 * `clashes` are the fields that both changed, with the value that is saved now.
 */
export function mergeFields<Form extends object>(base: Form, mine: Form, latest: Form) {
    const form = { ...mine };
    const clashes: Partial<Form> = {};
    for (const key of Object.keys(latest) as (keyof Form)[]) {
        if (latest[key] === base[key] || latest[key] === mine[key]) continue;
        if (mine[key] === base[key]) form[key] = latest[key];
        else clashes[key] = latest[key];
    }
    return { form, clashes };
}
