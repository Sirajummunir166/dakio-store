// The few public store facts the floating contact bubbles need: the Website
// chat's live state (on, corner) and the store's phone and WhatsApp number.
// Plain JS so the store layouts (server) can pick them and hand them to
// components/StoreInfo.jsx (client); only these fields reach the browser.
export function storeInfoOf(store) {
  if (!store) return null
  return {
    webchat: store.webchat === true,
    webchatPos: store.webchatPos === 'left' ? 'left' : 'right',
    phone: typeof store.phone === 'string' ? store.phone : null,
    whatsappNumber: typeof store.whatsappNumber === 'string' ? store.whatsappNumber : null,
  }
}
