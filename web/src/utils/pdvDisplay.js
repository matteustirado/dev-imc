export async function resolveTargetPdvScreen(browser = window) {
  if (browser.screen?.isExtended !== true) {
    throw new Error('Conecte o segundo monitor para abrir o PDV.');
  }
  if (typeof browser.getScreenDetails !== 'function') {
    throw new Error('Este navegador não permite identificar o segundo monitor.');
  }

  let details;
  try {
    details = await browser.getScreenDetails();
  } catch {
    throw new Error('Autorize o gerenciamento de telas para abrir o PDV no segundo monitor.');
  }

  const secondary = details?.screens?.find((screen) => screen.isPrimary === false);
  if (!secondary) throw new Error('O segundo monitor não foi identificado.');

  return secondary;
}

export function isOnSecondaryDisplay(popup, target) {
  const x = popup.screenX;
  const y = popup.screenY;
  const frameMargin = 8;
  return Number.isFinite(x) && Number.isFinite(y)
    && popup.outerWidth > 0 && popup.outerHeight > 0
    && x >= target.left - frameMargin && y >= target.top - frameMargin
    && x + popup.outerWidth <= target.left + target.width + frameMargin
    && y + popup.outerHeight <= target.top + target.height + frameMargin;
}
