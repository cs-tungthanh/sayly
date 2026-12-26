/**
 * Open the pronunciation popup for some text: the selection popup and the YouTube caption hover share it
 */

import { requestTranslation, isGeminiAvailable } from '../api/translation-client';
import { createPopup } from './popup-builder';
import { popupManager, type PopupRemoveListener, type PopupAnchor } from './popup-manager';
import {
  getShowCopyButton, getShowDefinitions, getGeminiAuto, getPopupSize, savePopupSize, getTheme, isDarkTheme,
  getAutoPlay, getAutoPlaySites, isAutoPlayOn, normalizeHostname
} from '../shared/utils';
import { makeResizable, applySavedSize, type PopupSize } from './resizable';
import { cachedSetting } from '../shared/settings-cache';
import { DARK_THEME_CSS_CLASS } from '../constants/app-constants';

const readShowCopyButton = cachedSetting('showCopyButton', getShowCopyButton);
const readTheme = cachedSetting('theme', getTheme);
const readShowDefinitions = cachedSetting('showDefinitions', getShowDefinitions);
const readPopupSize = cachedSetting('popupSize', getPopupSize);
const readGeminiAuto = cachedSetting('geminiAuto', getGeminiAuto);
const readAutoPlay = cachedSetting('autoPlay', getAutoPlay);
const readAutoPlaySites = cachedSetting('autoPlaySites', getAutoPlaySites);

/**
 * Settings that shape a popup, read once per popup
 */
export interface PopupLook {
  showCopy: boolean;
  dark: boolean;
  /** A Gemini API key is set and translation is on */
  gemini: boolean;
  /** Gemini is asked without a click when the text has more than one word */
  geminiAuto: boolean;
  /** A single selected word shows its English definitions with examples */
  definitions: boolean;
  /** The size the user resized popups to, or null for the default */
  size: PopupSize | null;
  /** The text plays as soon as the popup opens, on this site */
  autoPlay: boolean;
  /** This page's site, or null outside websites (the side panel) */
  site: string | null;
}

/**
 * This page's site for per-site settings, or null where Sayly runs on its own page (the side panel)
 */
function currentSite(): string | null {
  const { protocol, hostname } = window.location;
  return protocol === 'http:' || protocol === 'https:' ? normalizeHostname(hostname) : null;
}

export async function readPopupLook(): Promise<PopupLook> {
  const [showCopy, theme, gemini, geminiAuto, definitions, size, autoPlayDefault, autoPlaySites] = await Promise.all([
    readShowCopyButton(),
    readTheme(),
    isGeminiAvailable(),
    readGeminiAuto(),
    readShowDefinitions(),
    readPopupSize(),
    readAutoPlay(),
    readAutoPlaySites()
  ]);
  const site = currentSite();
  const autoPlay = isAutoPlayOn(site, autoPlayDefault, autoPlaySites);
  return { showCopy, dark: isDarkTheme(theme), gemini, geminiAuto, definitions, size, autoPlay, site };
}

/**
 * Show the popup for text with IPA and speech controls; the translation fills in when it arrives
 * @returns The popup element
 */
export function openTextPopup(
  text: string,
  position: PopupAnchor,
  look: PopupLook,
  onRemove?: PopupRemoveListener
): HTMLElement {
  const popup = createPopup(text, () => popupManager.removePopup(), {
    showCopy: look.showCopy,
    showGemini: look.gemini,
    autoGemini: look.geminiAuto,
    showDefinitions: look.definitions,
    autoPlay: look.autoPlay,
    site: look.site
  });
  popup.element.classList.toggle(DARK_THEME_CSS_CLASS, look.dark);
  // Sized before it is placed, so it is kept inside the window at that size
  if (look.size) applySavedSize(popup.element, look.size);
  makeResizable(popup.element, savePopupSize);
  popupManager.showPopup(popup.element, position, onRemove);
  // After showing: replacing the previous popup stops whatever it was playing
  if (look.autoPlay) popup.play();

  // A newer popup may have replaced this one before the request returned
  const isStillShown = () => popupManager.getCurrentPopup() === popup.element;

  requestTranslation(text).then((translation) => {
    if (isStillShown()) popup.setTranslation(translation);
  });

  return popup.element;
}
