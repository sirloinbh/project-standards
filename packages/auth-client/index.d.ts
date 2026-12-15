export type Role = 'owner' | 'user';

export type User = {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  /** owner for the owner account, otherwise user */
  role: Role;
  /** free until shared-billing sets another plan */
  plan: string;
  /** IANA time zone the user chose; Asia/Seoul by default */
  timeZone: string;
  /** Language tag the user chose; ko by default */
  locale: string;
  /** The terms and privacy version the user consented to, or null when there is none on record */
  consentVersion: string | null;
};

export type UserState =
  | { status: 'loading'; user: null }
  | { status: 'signed-in'; user: User }
  | { status: 'signed-out'; user: null }
  /** The user has not accepted the current terms, or lacks the sensitive-data consent: send them to consentUrl (#1593) */
  | { status: 'consent-required'; user: null }
  /** The app is owner-only and the user is not the owner (#1592) */
  | { status: 'owner-only'; user: null }
  | { status: 'error'; user: null };

type FetchLike = (url: string, init?: Record<string, unknown> | undefined) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

type RequestLike = { originalUrl?: string | undefined; url?: string | undefined; headers?: { cookie?: string | undefined } | undefined; user?: User | undefined };
type ResponseLike = { status(code: number): ResponseLike; json(body: unknown): unknown; set?: ((name: string, value: string) => unknown) | undefined; setHeader?: ((name: string, value: string) => unknown) | undefined };
type NextLike = () => void;

export type AuthMiddlewareOptions = {
  /** The auth service on the shared-auth Docker network, for example http://shared-auth-api:3110 */
  authUrl: string;
  fetch?: FetchLike | undefined;
  /** The app's registry name; sent as X-Sirloinbh-App so the auth service can refuse a non-owner in an owner-only app (403 owner_only) */
  app?: string | undefined;
  /** Most requests one user may make per window; more get 429 rate_limited. Off when omitted */
  userLimit?: { max: number; windowMs: number } | undefined;
  /** Called once per window when a user first goes over userLimit, for an alert. Must not throw (a throw is ignored) */
  onLimit?: ((info: { userId: string; count: number; windowMs: number }) => void) | undefined;
  /** How long a successful check is reused, in milliseconds. Default 30000 */
  cacheMs?: number | undefined;
  /** Timeout of one check, in milliseconds. Default 3000 */
  timeoutMs?: number | undefined;
  /** Paths that need no session. Default ['/api/health'] */
  publicPaths?: string[] | undefined;
  maxCached?: number | undefined;
  now?: (() => number) | undefined;
};

export const SESSION_COOKIES: readonly string[];
export function sessionCookies(header: string | undefined): string;
export function createAuthMiddleware(options: AuthMiddlewareOptions): (req: RequestLike, res: ResponseLike, next: () => void) => Promise<unknown>;
export function requireRole(...roles: Role[]): (req: RequestLike, res: ResponseLike, next: NextLike) => unknown;
export function meHandler(req: RequestLike, res: ResponseLike): void;
export function fetchUser(options?: { meUrl?: string | undefined; fetch?: FetchLike | undefined }): Promise<Exclude<UserState, { status: 'loading' }>>;
export function signInUrl(authOrigin: string, returnTo: string): string;
export function consentUrl(authOrigin: string, returnTo: string): string;
export function signOutUrl(authOrigin: string, returnTo: string): string;
export function createUseUser(react: {
  useState: <S>(initial: S) => [S, (next: S) => void];
  useEffect: (effect: () => void | (() => void), deps: unknown[]) => void;
}): (options?: { meUrl?: string | undefined; fetch?: FetchLike | undefined }) => UserState;
