import { createContext, useContext } from 'react';
import { language } from './localization';

// Standalone components default to English outside a language provider.
export const LANGUAGE = createContext(language('en'));
export function useLanguage() {
  return useContext(LANGUAGE);
}
