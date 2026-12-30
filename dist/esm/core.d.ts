export declare const US_BASE_URL = "https://api.email-validation.org";
export declare const EU_BASE_URL = "https://api-eu.email-validation.org";
/** Our five public statuses. */
export type Status = 'valid' | 'invalid' | 'catch_all' | 'unknown' | 'disposable';
export declare const STATUSES: readonly Status[];
/** The statuses that stop a request unless `stopStatuses` says otherwise. */
export declare const DEFAULT_STOP_STATUSES: readonly Status[];
/** The refusals whose sentence `messages` can replace. */
export type MessageKind = Status | 'unavailable' | 'missing' | 'not_an_address';
export declare const MESSAGES: Readonly<Record<MessageKind, string>>;
/** The API's result for one address (`POST /v1/validate`), as the API sends it. */
export interface ValidationResult {
    email: string;
    status: Status;
    reason: string;
    action: string;
    account: string | null;
    domain: string | null;
    did_you_mean: string | null;
    free_email: boolean | null;
    role_account: boolean | null;
    disposable: boolean | null;
    catch_all_domain: boolean | null;
    mx_found: boolean | null;
    mx_record: string | null;
    smtp_provider: string | null;
    domain_age_days: number | null;
    processed_at: string;
    credits_used: number;
    request_id: string;
    /** Fields the API adds later come through as they are. */
    [field: string]: unknown;
}
/**
 * Why there is no result:
 * - `missing`, `not_an_address`: the request had no address to check (`missing` and `malformed` decide; nothing is
 *   sent or logged);
 * - `no_api_key`, `base_url_not_allowed`, `base_url_empty`: the module's own settings;
 * - `timeout`, `network_error`: no answer from our API in time, or no connection;
 * - `rate_limited`: a 429 or 503 answer (checks pause until its Retry-After); `paused`: a request during that pause;
 * - `api_error`: any other error answer (`code` holds ours, e.g. `insufficient_credits`, `unauthorized`,
 *   `forbidden`, `key_daily_cap`, `internal_error`);
 * - `unexpected_response`: a redirect, or a 2xx answer that is not a result;
 * - `internal_error`: an unexpected error inside the check.
 */
export type NotCheckedReason = 'missing' | 'not_an_address' | 'no_api_key' | 'base_url_not_allowed' | 'base_url_empty' | 'timeout' | 'network_error' | 'rate_limited' | 'paused' | 'api_error' | 'unexpected_response' | 'internal_error';
export interface NotChecked {
    readonly why: NotCheckedReason;
    /** Our API's error code, when it answered with one. */
    readonly code: string | null;
    /** The HTTP status of our API's answer, when there was one. */
    readonly httpStatus: number | null;
    /** Our API's request id, when there was one. */
    readonly requestId: string | null;
    /** The Retry-After of a 429 or 503 answer, in seconds. */
    readonly retryAfterSeconds: number | null;
}
/** What a check gives back, and what the guard and the middleware put on the request. */
export interface EmailValidationOutcome {
    /** True when our API answered with a result. */
    readonly checked: boolean;
    /** True when the request is refused (the guard and the middleware throw an `EmailValidationException`). */
    readonly stopped: boolean;
    /** The API's result, or null when there is none. */
    readonly result: ValidationResult | null;
    /** Why there is no result, or null when there is one. */
    readonly notChecked: NotChecked | null;
}
/** Where warning lines go: Nest's `Logger` (the default), `console`, or anything with `warn(message)`. */
export interface WarnLogger {
    warn(message: string): unknown;
}
/**
 * The platform's request object (Express's on NestJS's Express platform), typed loosely on purpose: the package fits
 * every platform and needs no @types/express. `getEmail` may declare its own request type.
 */
export type AnyRequest = any;
/** What can differ per route (`@ValidateEmail({ … })`); the rest is the module's. */
export interface RouteOptions {
    /** The field of the parsed body holding the address. Default `'email'`. */
    field?: string;
    /** Reads the address from anywhere else (query, params, a nested field, a lookup). Replaces `field`. May be async. */
    getEmail?: (req: AnyRequest) => unknown;
    /** The statuses that refuse the request. Default `['invalid', 'disposable']`; `[]` refuses nothing. */
    stopStatuses?: readonly Status[];
    /**
     * Also refuses every result whose action is `remove`, whatever its status and whatever `stopStatuses` says: a known
     * spam trap or complainer is `valid` with the action `remove`. An `unknown` result is never refused by it. Default
     * `false`: only `stopStatuses` decides.
     */
    stopOnRemove?: boolean;
    /** No address (absent, null or blank): `'next'` (default: your own validation decides) or `'refuse'` (422). */
    missing?: 'next' | 'refuse';
    /**
     * A value that is present but not an address (not a string, such as an array from `{"email":["…"]}`, `email[]=…`
     * or `?email=a&email=b`; over 254 characters; not shaped `x@y`): `'refuse'` (default: 422 `email_not_an_address`,
     * nothing sent) or `'next'` (your own validation decides).
     */
    malformed?: 'refuse' | 'next';
}
/** `EmailValidationModule.forRoot(options)`. Every option has a default; the key can come from `EV_API_KEY`. */
export interface EmailValidationOptions extends RouteOptions {
    /** Your API key, read on the server. Default: the `EV_API_KEY` environment variable, read on each check. */
    apiKey?: string;
    /** `US_BASE_URL` (default) or `EU_BASE_URL` (EU data residency, the same key). Default: `EV_BASE_URL`, else US. */
    baseUrl?: string;
    /** A check that cannot be made lets the request go on (default `true`); `false` refuses it with 503. */
    failOpen?: boolean;
    /** Seconds our API may spend on the check, 5 to 15. Default 5. */
    timeout?: number;
    /** Seconds to wait for our answer, body included. Default 8, or `timeout` + 3 when that is more. */
    clientTimeout?: number;
    /** The HTTP status of a refusal, 400 to 499. Default 422. A check that could not be made (fail closed) is 503. */
    statusCode?: number;
    /** Replaces the sentence of a refusal, by kind. */
    messages?: Partial<Record<MessageKind, string>>;
    /** Where the outcome goes on the request, besides `@EmailValidationOutcome()`. Default `'emailValidation'`. */
    property?: string;
    /** Where the warning lines go. Default: Nest's `Logger` (context `EmailValidation`); `false` logs nothing. */
    logger?: false | WarnLogger;
    /** The `fetch` used to call our API. Default: the global `fetch`. */
    fetch?: typeof globalThis.fetch;
}
/** The refusal of a stopped outcome: what the guard's and the middleware's exception answers with. */
export interface Refusal {
    /** `statusCode` (default 422), or 503 for a check that could not be made (fail closed). */
    readonly statusCode: number;
    /**
     * `email_<status>`, `email_refused` (a `valid` address refused only for its action), `email_unavailable`,
     * `email_missing` or `email_not_an_address`.
     */
    readonly code: string;
    /** One of `MESSAGES` (or yours): never the address, the key or our API's own error text. */
    readonly message: string;
    /** The result's status, or null when there is no result or the code is `email_refused`. */
    readonly emailStatus: Status | null;
    /** Our API's request id, or null. */
    readonly requestId: string | null;
    /** The response body: `{ error: { code, message, status, did_you_mean } }`. */
    readonly body: {
        readonly error: {
            readonly code: string;
            readonly message: string;
            readonly status: Status | null;
            readonly did_you_mean: string | null;
        };
    };
}
interface RouteConfig {
    readonly field?: string;
    readonly getEmail?: (req: AnyRequest) => unknown;
    readonly stop?: readonly Status[];
    readonly stopOnRemove?: boolean;
    readonly missing?: 'next' | 'refuse';
    readonly malformed?: 'refuse' | 'next';
}
export interface Config {
    readonly apiKey: string | undefined;
    readonly baseUrl: string | undefined;
    readonly field: string;
    readonly getEmail: ((req: AnyRequest) => unknown) | undefined;
    readonly stop: readonly Status[];
    readonly stopOnRemove: boolean;
    readonly failOpen: boolean;
    readonly missing: 'next' | 'refuse';
    readonly malformed: 'refuse' | 'next';
    readonly timeout: number;
    readonly clientTimeoutMs: number;
    readonly statusCode: number;
    readonly messages: Readonly<Record<MessageKind, string>>;
    readonly property: string;
    readonly logger: WarnLogger | null;
    readonly fetch: typeof globalThis.fetch | undefined;
}
/** A route's settings, checked once (when `@ValidateEmail()` decorates the route). */
export type CheckedRouteOptions = RouteConfig & {
    readonly [ROUTE]: true;
};
declare const ROUTE: unique symbol;
/**
 * Where the guard and the middleware put the outcome on the request besides `property`, for
 * `@EmailValidationOutcome()` (a parameter decorator cannot read the module's options). `Symbol.for`, so the CommonJS
 * and ESM builds agree.
 */
export declare const OUTCOME_KEY: unique symbol;
/** A route's options checked once; a mistake throws a TypeError when the class is defined, not on a request. */
export declare function configureRoute(options?: unknown): CheckedRouteOptions;
/**
 * The module's options checked and filled in once, when the app starts. A mistake throws a TypeError at start-up
 * instead of letting requests through unchecked. The messages name the option, never its value.
 */
export declare function configure(options: unknown, defaultLogger: WarnLogger | null): Config;
/** The check, with its own pause after a 429 or 503 (one per module, shared by its guard, middleware and service). */
export declare class Checker {
    #private;
    readonly config: Config;
    constructor(config: Config);
    /** Reads the address from the request (`field` or `getEmail`) and checks it. Never rejects. */
    checkRequest(req: AnyRequest, route?: CheckedRouteOptions): Promise<EmailValidationOutcome>;
    /** Checks a value you read yourself; `missing`, `malformed`, `stopStatuses` and `stopOnRemove` apply as on a route. Never rejects. */
    checkValue(value: unknown, route?: CheckedRouteOptions): Promise<EmailValidationOutcome>;
}
/** The refusal for an outcome (whether or not it is stopped: the caller decides that). */
export declare function refusalFor(cfg: Config, outcome: EmailValidationOutcome): Refusal;
/**
 * True when a route's options change nothing (no `field`, `getEmail`, `stopStatuses`, `stopOnRemove`, `missing`,
 * `malformed`).
 */
export declare function isPlainRoute(route: CheckedRouteOptions | undefined): boolean;
/**
 * Puts the outcome on the request: on `OUTCOME_KEY` (for `@EmailOutcome()` and a later check) and on `property`
 * (default `emailValidation`; a request whose field cannot be set keeps the outcome on `OUTCOME_KEY` only).
 */
export declare function attachOutcome(req: AnyRequest, cfg: Config, outcome: EmailValidationOutcome, route: CheckedRouteOptions | undefined): void;
/** The outcome the guard or the middleware put on this request, or undefined when neither ran on it. */
export declare function outcomeOf(req: AnyRequest): EmailValidationOutcome | undefined;
/**
 * An earlier outcome of this request that a check with `route`'s options may use instead of checking again: only one
 * made by the same module, either with its own reading and rules for a route that changes neither, or under the very
 * same route options. Anything else is checked again (a route's own field, stop list or missing rule could otherwise
 * be skipped by what the client sends). An outcome with no address (`missing`, `not_an_address`) is never reused: it
 * made no call, and a later guard may find the address an earlier guard could not (a `getEmail` reading `req.user`
 * that a controller's own guard sets, or a lookup that failed once), so reading again is free and keeps the check.
 */
export declare function reusableOutcome(req: AnyRequest, cfg: Config, route: CheckedRouteOptions | undefined): EmailValidationOutcome | undefined;
export {};
