/**
 * Module hook: passes the ?page=N of a module on to the modules it imports, so that each test
 * loads its own copy of the app. Its modules read the page and set up their state when imported.
 */
export async function resolve(specifier, context, nextResolve) {
  const resolved = await nextResolve(specifier, context);
  const page = context.parentURL && new URL(context.parentURL).searchParams.get('page');
  if (!page || !specifier.startsWith('./')) return resolved;
  return { ...resolved, url: `${resolved.url}?page=${page}` };
}
