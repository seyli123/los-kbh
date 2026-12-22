// The routes come from openrouteservice. Not connected yet, so there is no key.
export class RouteError extends Error {
  constructor(code) { super(code); this.code = code; }
}
export async function askRoute() { throw new RouteError('no-key'); }
