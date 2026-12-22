import { registerHooks } from 'node:module';

// Packager 20, universal 3 and osx-sign 2 still import the old default
// export. Limit the compatibility alias to their build-time imports.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'plist' && context.parentURL?.includes('/node_modules/@electron/'))
      return next(new URL('./plist.mjs', import.meta.url).href, context);
    return next(specifier, context);
  },
});
export const { packager } = await import('@electron/packager').finally(() => hooks.deregister());
