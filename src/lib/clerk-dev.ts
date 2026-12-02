/**
 * Clerk lokal abschalten, um das Frontend ohne Login durchzuklicken.
 *
 * Gilt nur in der Entwicklung und nur mit NEXT_PUBLIC_DISABLE_CLERK_IN_DEV=true.
 * In Produktion ist Clerk immer an, egal was in der Variable steht.
 *
 * Middleware, Admin-Geruest und Login-Seite muessen dieselbe Antwort bekommen.
 * Laeuft die Middleware ohne Clerk, die Seite aber mit, wirft jeder auth()-Aufruf.
 */
export const skipClerkInDev =
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_DISABLE_CLERK_IN_DEV === 'true'
