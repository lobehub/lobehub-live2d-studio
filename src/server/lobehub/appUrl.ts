/**
 * The LobeHub deployment this app signs in against. It runs on a subdomain of LobeHub's cookie domain
 * (`live2d.lobehub.com` next to `app.lobehub.com`; `lobehub.com` itself is the marketing site and has no sign-in return route), so the browser's LobeHub session cookie reaches it and the server just
 * forwards that cookie: this app keeps no session, token or key of its own. Locally both run on `localhost`
 * (cookies ignore the port).
 */
export const getLobehubAppUrl = (): string => process.env.LOBEHUB_APP_URL || 'https://app.lobehub.com';
