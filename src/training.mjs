// The training strip: one line across the top of every page that says to use
// made-up information only. It follows one key in public-config.json.
import { t } from "./client-text.mjs";
import { esc } from "./ui.mjs";

/** The switch, read once at start-up. Only a real `true` turns it on. */
export const trainingFromConfig = (config) => config?.training === true;

/**
 * The strip in the screen language, or nothing when the switch is off. The
 * stylesheet makes room for it wherever something is held to the window's top.
 */
export const trainingStrip = (state, lang) =>
  state?.training === true ? `<p class="training-strip" role="note">${esc(t("frame.training", {}, lang))}</p>` : "";
