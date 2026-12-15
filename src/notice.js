/**
 * The notice a phone is shown on arrival (ho-08.66 Decision 3): this garden is
 * made for a desktop. It is the page's own `<dialog>`, opened over everything,
 * so the browser moves focus into it, keeps it there, closes it on Escape and
 * gives focus back. Closed once, it does not come back on that device; where
 * storage is refused it simply shows again.
 */

/** The local-storage key that says the notice has been read on this device. */
export const NOTICE_KEY = 'shoshin:desktop-notice';

/** The screens the notice is for: the width at which the page takes its phone form (styles.css). */
export const NARROW = '(max-width: 680px)';

/**
 * Show the notice if this is a narrow screen that has not read it.
 * @param {Pick<HTMLDialogElement, 'showModal' | 'addEventListener'>} dialog its button closes it in the markup (`method="dialog"`)
 * @param {{ narrow: boolean, storage: () => Pick<Storage, 'getItem' | 'setItem'> }} opts
 *   `storage` asks for the device's storage; asking may itself throw where it is refused
 * @returns {boolean} whether it was shown
 */
export function showNotice(dialog, { narrow, storage }) {
  if (!narrow) return false;
  try {
    if (storage().getItem(NOTICE_KEY) != null) return false;
  } catch {
    // Storage refused: nothing says it has been read.
  }
  dialog.addEventListener('close', () => {
    try {
      storage().setItem(NOTICE_KEY, '1');
    } catch {
      // Storage refused: it shows again next time.
    }
  });
  dialog.showModal();
  return true;
}
