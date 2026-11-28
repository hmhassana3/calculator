// Loads MathLive (the 2D math editor) once and configures it for offline use.
// This module is only imported on demand, so the Standard calculator stays light.
import { MathfieldElement } from 'mathlive';

// Resolve against the page URL (works under any GitHub Pages sub-path and offline).
MathfieldElement.fontsDirectory = new URL('fonts', document.baseURI).href.replace(/\/$/, '');
MathfieldElement.soundsDirectory = null; // no sound files are shipped
MathfieldElement.keypressSound = null;
MathfieldElement.plonkSound = null;

export { MathfieldElement };
export type { Selection } from 'mathlive';
