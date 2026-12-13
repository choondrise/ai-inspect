import { createContext, useContext } from 'react';
import { language } from './localization';

// The offline design review uses its original English copy without a provider.
export const LANGUAGE = createContext(language('en'));
export function useLanguage() {
  return useContext(LANGUAGE);
}
