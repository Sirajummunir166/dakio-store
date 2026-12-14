'use client';
import { createContext, useContext } from 'react';

// The store facts most Studio routes never pass down (lib/storeInfo.js):
// both store layouts provide them from the store they already read, so no
// page fetches anything more. Read by the floating contact bubbles.
const Ctx = createContext(null);

export function StoreInfoProvider({ info, children }) {
  return <Ctx.Provider value={info || null}>{children}</Ctx.Provider>;
}

export const useStoreInfo = () => useContext(Ctx);
