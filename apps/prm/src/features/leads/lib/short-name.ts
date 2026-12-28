/** A name can have 160 characters, and a message on a phone has room for few. */
export function shortName(name: string, most = 40): string {
    const letters = [...name];
    return letters.length > most ? `${letters.slice(0, most).join('').trimEnd()}…` : name;
}
