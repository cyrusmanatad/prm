import { base } from './base.js';
import { hooks } from './hooks.js';

/** React with Vite, and shared React packages. */
export const react = [{ ignores: ['dist/**'] }, ...base, hooks];

export default react;
