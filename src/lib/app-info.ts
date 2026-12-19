import "server-only";
import pkg from "../../package.json";

/**
 * The app's version, from package.json. Bump it with every deploy
 * (`npm version patch|minor|major --no-git-tag-version`): see README → Releasing.
 */
export const APP_VERSION: string = pkg.version;

/**
 * Sunflower Tools is split into sections by audience; this build is the doctors' one.
 * The label shows under the wordmark, on the sign-in page and in the app's description.
 */
export const APP_SECTION = "Doctors";
export const APP_TAGLINE = "Everyday tools for doctors, in one place.";
