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


export async function openPdvOnSecondaryMonitor({ previous = null, browser = window } = {}) {
  const target = await resolveTargetPdvScreen(browser);
  const left = target.availLeft ?? target.left;
  const top = target.availTop ?? target.top;
  const width = target.availWidth ?? target.width;
  const height = target.availHeight ?? target.height;
  const opened = browser.open('about:blank', 'vortice_pdv_' + Date.now(),
    'popup=yes,resizable=yes,scrollbars=no,left=' + left + ',top=' + top + ',width=' + width + ',height=' + height);

  if (!opened) throw new Error('Permita pop-ups do Vórtice e clique novamente para abrir o PDV.');

  try {
    opened.resizeTo(width, height);
    opened.moveTo(left, top);
    await new Promise((resolve) => browser.setTimeout(resolve, 180));
    if (opened.closed || !isOnSecondaryDisplay(opened, target)) throw new Error();
  } catch {
    if (!opened.closed) opened.close();
    throw new Error('Não foi possível posicionar o PDV no segundo monitor.');
  }

  if (previous && !previous.closed) {
    try { previous.close(); } catch {}
  }

  try {
    const channel = new browser.BroadcastChannel('vortice_cfd_sync');
    channel.postMessage({ type: 'CLOSE_PDV' });
    channel.close();
  } catch {}

  opened.location.replace(browser.location.origin + '/?view=pdv&autofs=1');
  opened.focus();
  return opened;
}
