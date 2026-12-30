"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Checker = exports.OUTCOME_KEY = exports.MESSAGES = exports.DEFAULT_STOP_STATUSES = exports.STATUSES = exports.EU_BASE_URL = exports.US_BASE_URL = void 0;
exports.configureRoute = configureRoute;
exports.configure = configure;
exports.refusalFor = refusalFor;
exports.isPlainRoute = isPlainRoute;
exports.attachOutcome = attachOutcome;
exports.outcomeOf = outcomeOf;
exports.reusableOutcome = reusableOutcome;
// email-validation.org for NestJS: the check itself, with no NestJS in it (the module, guard, middleware and service in
// nest.ts are thin layers over this file, and the core tests run it without NestJS installed).
//
// One `POST /v1/validate` per checked request, never retried; a check that cannot be made (our API slow, down, out of
// credits, rate limited, a wrong key) lets the request go on unless `failOpen` is false (fail open). One warning line
// for such a check, with our error code and request id, never the address or the key.
const version_ts_1 = require("./version.js");
exports.US_BASE_URL = 'https://api.email-validation.org';
exports.EU_BASE_URL = 'https://api-eu.email-validation.org';
exports.STATUSES = Object.freeze(['valid', 'invalid', 'catch_all', 'unknown', 'disposable']);
/** The statuses that stop a request unless `stopStatuses` says otherwise. */
exports.DEFAULT_STOP_STATUSES = Object.freeze(['invalid', 'disposable']);
// `unknown` results that mean our side could not finish the check, not something about the address: they never stop
// a request, even when `unknown` is in `stopStatuses`.
const OUR_SIDE_REASONS = ['timeout', 'internal_error'];
// The key goes to our two API origins only; plain http only to this machine (a local stub for tests).
const LOOPBACK_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
// Clearly not an address: nothing is sent (our other framework packages use the same shape and length).
const ADDRESS_SHAPE = /^[^@\s]+@[^@\s]+$/;
const MAX_ADDRESS_LENGTH = 254;
// After a 429 or 503 (not `key_daily_cap`) without Retry-After no check is sent for this long; a longer Retry-After
// is cut to MAX_PAUSE_S.
const DEFAULT_PAUSE_S = 30;
const MAX_PAUSE_S = 300;
exports.MESSAGES = Object.freeze({
    invalid: 'This address cannot receive email. Please check it for typos.',
    disposable: 'Please use a permanent email address, not a disposable one.',
    catch_all: 'We could not confirm that this address can receive email. Please use another address.',
    unknown: 'We could not confirm that this address can receive email. Please try again or use another address.',
    valid: 'Please use a different email address.',
    unavailable: 'We could not check this address right now. Please try again in a moment.',
    missing: 'Please enter your email address.',
    not_an_address: 'Please enter a valid email address.',
});
const ROUTE = Symbol('email-validation.route');
/**
 * Where the guard and the middleware put the outcome on the request besides `property`, for
 * `@EmailValidationOutcome()` (a parameter decorator cannot read the module's options). `Symbol.for`, so the CommonJS
 * and ESM builds agree.
 */
exports.OUTCOME_KEY = Symbol.for('email-validation.nestjs.outcome');
function typeError(where, what) {
    throw new TypeError(`${where}: ${what}`);
}
function own(o, key) {
    return Object.hasOwn(o, key) && o[key] !== undefined;
}
function checkRoute(o, where) {
    const route = {};
    if (own(o, 'field')) {
        if (typeof o.field !== 'string' || o.field === '')
            typeError(where, 'field must be a non-empty string');
        route.field = o.field;
    }
    if (own(o, 'getEmail')) {
        if (typeof o.getEmail !== 'function')
            typeError(where, 'getEmail must be a function');
        route.getEmail = o.getEmail;
    }
    if (own(o, 'stopStatuses')) {
        const list = o.stopStatuses;
        if (!Array.isArray(list))
            typeError(where, `stopStatuses must be an array of statuses: ${exports.STATUSES.join(', ')}`);
        const wrong = list.filter((s) => !exports.STATUSES.includes(s));
        if (wrong.length > 0) {
            typeError(where, `stopStatuses: ${wrong.map((s) => JSON.stringify(s)).join(', ')} is not a status (${exports.STATUSES.join(', ')})`);
        }
        route.stop = Object.freeze([...new Set(list)]);
    }
    if (own(o, 'stopOnRemove')) {
        if (typeof o.stopOnRemove !== 'boolean')
            typeError(where, 'stopOnRemove must be true or false');
        route.stopOnRemove = o.stopOnRemove;
    }
    if (own(o, 'missing')) {
        if (o.missing !== 'next' && o.missing !== 'refuse')
            typeError(where, "missing must be 'next' or 'refuse'");
        route.missing = o.missing;
    }
    if (own(o, 'malformed')) {
        if (o.malformed !== 'next' && o.malformed !== 'refuse')
            typeError(where, "malformed must be 'refuse' or 'next'");
        route.malformed = o.malformed;
    }
    return route;
}
/** A route's options checked once; a mistake throws a TypeError when the class is defined, not on a request. */
function configureRoute(options = {}) {
    const where = '@ValidateEmail()';
    if (options === null || typeof options !== 'object')
        typeError(where, 'options must be an object');
    if (Object.hasOwn(options, ROUTE))
        return options;
    const known = ['field', 'getEmail', 'stopStatuses', 'stopOnRemove', 'missing', 'malformed'];
    for (const key of Object.keys(options)) {
        if (!known.includes(key)) {
            typeError(where, `${JSON.stringify(key)} is not a route option (${known.join(', ')}); set it in forRoot()`);
        }
    }
    return Object.freeze({ ...checkRoute(options, where), [ROUTE]: true });
}
/**
 * The module's options checked and filled in once, when the app starts. A mistake throws a TypeError at start-up
 * instead of letting requests through unchecked. The messages name the option, never its value.
 */
function configure(options, defaultLogger) {
    const where = 'EmailValidationModule';
    if (options === null || options === undefined)
        options = {};
    if (typeof options !== 'object')
        typeError(where, 'options must be an object');
    const o = options;
    if (own(o, 'apiKey') && typeof o.apiKey !== 'string')
        typeError(where, 'apiKey must be a string');
    if (own(o, 'baseUrl') && allowedOrigin(o.baseUrl) === null) {
        typeError(where, `baseUrl must be ${exports.US_BASE_URL} or ${exports.EU_BASE_URL} (plain http only to localhost, 127.0.0.1 or [::1])`);
    }
    const route = checkRoute(o, where);
    if (own(o, 'failOpen') && typeof o.failOpen !== 'boolean')
        typeError(where, 'failOpen must be true or false');
    const timeout = own(o, 'timeout') ? o.timeout : 5;
    if (typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 5 || timeout > 15) {
        typeError(where, 'timeout must be a whole number of seconds, 5 to 15');
    }
    // a few seconds above the API's timeout, so a slow check comes back `unknown` (free) instead of failing open
    const clientTimeout = own(o, 'clientTimeout') ? o.clientTimeout : Math.max(8, timeout + 3);
    if (typeof clientTimeout !== 'number' || !(clientTimeout > 0) || clientTimeout > 60) {
        typeError(where, 'clientTimeout must be a number of seconds above 0, at most 60');
    }
    const statusCode = own(o, 'statusCode') ? o.statusCode : 422;
    if (typeof statusCode !== 'number' || !Number.isInteger(statusCode) || statusCode < 400 || statusCode > 499) {
        typeError(where, 'statusCode must be 400 to 499');
    }
    const messages = { ...exports.MESSAGES };
    if (own(o, 'messages')) {
        if (o.messages === null || typeof o.messages !== 'object')
            typeError(where, 'messages must be an object');
        for (const [kind, text] of Object.entries(o.messages)) {
            if (!Object.hasOwn(exports.MESSAGES, kind)) {
                typeError(where, `messages: ${JSON.stringify(kind)} is not one of ${Object.keys(exports.MESSAGES).join(', ')}`);
            }
            if (typeof text !== 'string' || text.trim() === '')
                typeError(where, `messages.${kind} must be a non-empty string`);
            messages[kind] = text;
        }
    }
    const property = own(o, 'property') ? o.property : 'emailValidation';
    if (typeof property !== 'string' || property === '')
        typeError(where, 'property must be a non-empty string');
    if (RESERVED_PROPERTIES.includes(property)) {
        typeError(where, `property must not be one of the request's own fields (${RESERVED_PROPERTIES.join(', ')})`);
    }
    let logger = defaultLogger;
    if (own(o, 'logger')) {
        const given = o.logger;
        if (given === false)
            logger = null;
        else if (given === null || typeof given !== 'object' || typeof given.warn !== 'function') {
            typeError(where, 'logger must be false or an object with a warn(message) method');
        }
        else
            logger = given;
    }
    if (own(o, 'fetch') && typeof o.fetch !== 'function')
        typeError(where, 'fetch must be a function');
    return Object.freeze({
        // own properties only, as checked above: an inherited value is never used (never an unchecked fetch with the key)
        apiKey: own(o, 'apiKey') ? o.apiKey : undefined,
        baseUrl: own(o, 'baseUrl') ? (allowedOrigin(o.baseUrl) ?? undefined) : undefined,
        field: route.field ?? 'email',
        getEmail: route.getEmail,
        stop: route.stop ?? exports.DEFAULT_STOP_STATUSES,
        stopOnRemove: route.stopOnRemove ?? false,
        failOpen: own(o, 'failOpen') ? o.failOpen : true,
        missing: route.missing ?? 'next',
        malformed: route.malformed ?? 'refuse',
        timeout,
        clientTimeoutMs: Math.round(clientTimeout * 1000),
        statusCode,
        messages: Object.freeze(messages),
        property,
        logger,
        fetch: own(o, 'fetch') ? o.fetch : undefined,
    });
}
// Names `property` may not take: the request's own fields on NestJS's platforms (overwriting one would change what
// the app reads) and names that reach the prototype.
const RESERVED_PROPERTIES = [
    'body',
    'query',
    'params',
    'headers',
    'method',
    'url',
    'originalUrl',
    'path',
    'cookies',
    'signedCookies',
    'user',
    'session',
    'file',
    'files',
    'ip',
    'ips',
    'hostname',
    'protocol',
    'raw',
    'socket',
    '__proto__',
    'constructor',
    'prototype',
];
/** Our US or EU origin, or a loopback http origin; null for anything else. */
function allowedOrigin(value) {
    if (typeof value !== 'string')
        return null;
    const origin = value.trim().replace(/\/+$/, '');
    if (origin === exports.US_BASE_URL || origin === exports.EU_BASE_URL || LOOPBACK_ORIGIN.test(origin))
        return origin;
    return null;
}
function settings(cfg, route) {
    // A route's field replaces the module's getEmail, and a route's getEmail replaces the module's field.
    const routeReads = route !== undefined && (route.field !== undefined || route.getEmail !== undefined);
    return {
        field: route?.field ?? cfg.field,
        getEmail: routeReads ? route.getEmail : cfg.getEmail,
        stop: route?.stop ?? cfg.stop,
        stopOnRemove: route?.stopOnRemove ?? cfg.stopOnRemove,
        missing: route?.missing ?? cfg.missing,
        malformed: route?.malformed ?? cfg.malformed,
    };
}
/** True when `text` holds 12 or more characters of the key in a row: such a value is never kept. */
function sharesKey(text, key) {
    const run = 12;
    if (key.length < run)
        return key !== '' && text.includes(key);
    for (let i = 0; i + run <= key.length; i++)
        if (text.includes(key.slice(i, i + run)))
            return true;
    return false;
}
/** Our error code as sent (lowercase, digits, `_`), never cleaned into shape: anything else is no code. */
function codeOf(value, key) {
    return typeof value === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value) && !sharesKey(value, key) ? value : '';
}
/** A request id of our shape (`req_` and letters or digits), else null. */
function requestIdOf(value, key) {
    return typeof value === 'string' && /^req_[A-Za-z0-9]{1,60}$/.test(value) && !sharesKey(value, key) ? value : null;
}
/** A copy of a value without any string or name that holds a run of the key (dropped from objects and arrays). */
function withoutKey(value, key) {
    if (typeof value === 'string')
        return sharesKey(value, key) ? undefined : value;
    if (Array.isArray(value))
        return value.map((v) => withoutKey(v, key)).filter((v) => v !== undefined);
    if (value === null || typeof value !== 'object')
        return value;
    const copy = {};
    for (const [name, v] of Object.entries(value)) {
        if (sharesKey(name, key))
            continue; // a name can quote the key too
        const kept = withoutKey(v, key);
        if (kept !== undefined)
            copy[name] = kept;
    }
    return copy;
}
/**
 * The API's result without anything that quotes the key (a broken or hostile proxy in front of our API): such a
 * field is dropped, the reason kept only in our shape and the request id only as ours.
 */
function keyFree(result, key) {
    const copy = withoutKey(result, key);
    copy.reason = typeof copy.reason === 'string' && /^[a-z_]{1,64}$/.test(copy.reason) ? copy.reason : '';
    if (copy.request_id !== undefined) {
        const id = requestIdOf(copy.request_id, key);
        if (id === null)
            delete copy.request_id;
        else
            copy.request_id = id;
    }
    if (copy.did_you_mean === undefined && result.did_you_mean !== undefined)
        copy.did_you_mean = null;
    return copy;
}
/** The check, with its own pause after a 429 or 503 (one per module, shared by its guard, middleware and service). */
class Checker {
    config;
    #pausedUntil = 0;
    #warnedUnparsed = new Set();
    constructor(config) {
        this.config = config;
    }
    /** Reads the address from the request (`field` or `getEmail`) and checks it. Never rejects. */
    async checkRequest(req, route) {
        const s = settings(this.config, route);
        let value;
        try {
            // awaited: getEmail may be async (a lookup); its rejection is handled here like a throw
            value = await this.#read(req, s);
        }
        catch (err) {
            // A custom getEmail that threw or rejected: only the error's name is logged (its message may quote the
            // request), and the request is treated as one without an address (the `missing` option decides).
            this.#warn(`email-validation: getEmail threw ${err instanceof Error ? err.name : typeof err}; no address was read.`);
            return notChecked('missing', {}, s.missing === 'refuse');
        }
        return this.#checkValue(value, s);
    }
    /** Checks a value you read yourself; `missing`, `malformed`, `stopStatuses` and `stopOnRemove` apply as on a route. Never rejects. */
    checkValue(value, route) {
        return this.#checkValue(value, settings(this.config, route));
    }
    async #checkValue(value, s) {
        if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
            return notChecked('missing', {}, s.missing === 'refuse');
        }
        // Present but not an address: an array or object (`{"email":["…"]}`, `email[]=…`, `?email=a&email=b`) would
        // otherwise reach an app that turns it back into a string unchecked, so `malformed` refuses it by default.
        if (typeof value !== 'string')
            return notChecked('not_an_address', {}, s.malformed === 'refuse');
        const email = value.trim();
        if (email.length > MAX_ADDRESS_LENGTH || !ADDRESS_SHAPE.test(email)) {
            return notChecked('not_an_address', {}, s.malformed === 'refuse');
        }
        try {
            return await this.#send(email, s);
        }
        catch {
            // Nothing in #send throws on purpose; if something does, the request is not held up by it.
            return this.#unfinished('internal_error', {});
        }
    }
    #read(req, s) {
        if (s.getEmail)
            return s.getEmail(req);
        const body = req === null || typeof req !== 'object' ? undefined : req.body;
        if (body === undefined) {
            this.#warnUnparsed(req);
            return undefined;
        }
        if (body === null || typeof body !== 'object')
            return undefined;
        // Own properties only: a field name such as "constructor" never reads the prototype.
        return Object.hasOwn(body, s.field) ? body[s.field] : undefined;
    }
    /**
     * A request that carries a body nobody parsed before the check (no `req.body`): one warning per kind, so a missed
     * form is said once. A request without a body (a GET, say) warns nothing and uses up nothing. Multipart forms are
     * parsed by a file interceptor, which runs after guards and middleware: the check cannot see their fields.
     */
    #warnUnparsed(req) {
        const headers = req !== null && typeof req === 'object' ? req.headers : undefined;
        if (headers === null || typeof headers !== 'object')
            return;
        const length = Number(headers['content-length']);
        const hasBody = (Number.isFinite(length) && length > 0) || headers['transfer-encoding'] !== undefined;
        if (!hasBody)
            return;
        const type = typeof headers['content-type'] === 'string' ? headers['content-type'].toLowerCase() : '';
        const kind = type.startsWith('multipart/form-data') ? 'multipart' : 'other';
        if (this.#warnedUnparsed.has(kind))
            return;
        this.#warnedUnparsed.add(kind);
        this.#warn(kind === 'multipart'
            ? 'email-validation: a multipart/form-data body is parsed after guards and middleware (by a file ' +
                "interceptor), so there is no address to check here: check it in the handler with EmailValidationService's " +
                "check(), or set missing: 'refuse' on that route."
            : 'email-validation: the request has a body that was not parsed before the check, so there is no address to ' +
                "check: NestJS's body parser (on by default) reads JSON and URL-encoded bodies; for another type pass " +
                "getEmail, or check it in the handler with EmailValidationService's check().");
    }
    /** One `POST /v1/validate`, never retried. */
    async #send(email, s) {
        const cfg = this.config;
        const apiKey = (cfg.apiKey ?? process.env.EV_API_KEY ?? '').trim();
        if (apiKey === '' || /\s/.test(apiKey))
            return this.#unfinished('no_api_key', {});
        const envBase = process.env.EV_BASE_URL;
        // a present but empty or blank EV_BASE_URL is a mistake, never the US default: nothing is sent
        if (cfg.baseUrl === undefined && envBase !== undefined && envBase.trim() === '')
            return this.#unfinished('base_url_empty', {});
        const origin = cfg.baseUrl ?? (envBase === undefined ? exports.US_BASE_URL : allowedOrigin(envBase));
        if (origin === null)
            return this.#unfinished('base_url_not_allowed', {});
        if (Date.now() < this.#pausedUntil)
            return this.#unfinished('paused', {}, true);
        const fetchFn = cfg.fetch ?? globalThis.fetch;
        let response;
        let text;
        let timer;
        // The signal covers a fetch that honours it; this timer covers one that does not (a custom fetch), so a request
        // is never held longer than clientTimeout either way.
        const deadline = new Promise((_resolve, reject) => {
            timer = setTimeout(() => reject(new DOMException('clientTimeout passed', 'TimeoutError')), cfg.clientTimeoutMs);
        });
        try {
            const exchange = (async () => {
                const answer = await fetchFn(`${origin}/v1/validate`, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'User-Agent': `email-validation-nestjs/${version_ts_1.VERSION}`,
                    },
                    body: JSON.stringify({ email, timeout: cfg.timeout }),
                    // the Authorization header never travels to another host
                    redirect: 'manual',
                    // covers the body too
                    signal: AbortSignal.timeout(cfg.clientTimeoutMs),
                });
                return { answer, body: await answer.text() };
            })();
            // the losing side's rejection is handled, never left unhandled
            exchange.catch(() => undefined);
            const won = await Promise.race([exchange, deadline]);
            response = won.answer;
            text = won.body;
        }
        catch (err) {
            // Never retried: the check may have run and been charged, and the person is waiting.
            const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
            return this.#unfinished(timedOut ? 'timeout' : 'network_error', {});
        }
        finally {
            clearTimeout(timer);
        }
        let body = null;
        try {
            body = JSON.parse(text);
        }
        catch {
            // not JSON (e.g. an error page in front of our API)
        }
        const headerId = requestIdOf(response.headers.get('x-request-id'), apiKey);
        if (response.status === 200 && isResult(body)) {
            return judged(keyFree(body, apiKey), s.stop, s.stopOnRemove);
        }
        const envelope = body !== null && typeof body === 'object' ? body.error : undefined;
        const error = envelope !== null && typeof envelope === 'object' ? envelope : {};
        const code = codeOf(error.code, apiKey) || null;
        const requestId = requestIdOf(error.request_id, apiKey) ?? headerId;
        const details = { code, httpStatus: response.status, requestId };
        if ((response.status === 429 || response.status === 503) && code !== 'key_daily_cap') {
            const after = retryAfterSeconds(response.headers.get('retry-after'));
            const pause = Math.min(after === null ? DEFAULT_PAUSE_S : after, MAX_PAUSE_S);
            this.#pausedUntil = Date.now() + pause * 1000;
            return this.#unfinished('rate_limited', { ...details, retryAfterSeconds: after });
        }
        const unexpected = response.status >= 200 && response.status < 400;
        return this.#unfinished(unexpected ? 'unexpected_response' : 'api_error', details);
    }
    /** A check that could not be made: `failOpen` decides, and one warning line is logged (not for `paused`). */
    #unfinished(why, details, quiet = false) {
        const cfg = this.config;
        if (!quiet) {
            const parts = [
                `code=${details.code ?? 'none'}`,
                `http=${details.httpStatus ?? 'none'}`,
                `request_id=${details.requestId ?? 'none'}`,
            ];
            this.#warn(`email-validation: the address was not checked (${why}); the request was ${cfg.failOpen ? 'let through (fail open)' : 'refused (fail closed)'} [${parts.join(' ')}]`);
        }
        return notChecked(why, details, !cfg.failOpen);
    }
    #warn(line) {
        const logger = this.config.logger;
        if (!logger)
            return;
        try {
            const returned = logger.warn(line);
            // an async logger's rejection is handled too, never left to end the process
            if (returned && typeof returned.then === 'function')
                returned.then(undefined, () => undefined);
        }
        catch {
            // a broken logger never breaks the request
        }
    }
}
exports.Checker = Checker;
function isResult(body) {
    return (body !== null &&
        typeof body === 'object' &&
        !Array.isArray(body) &&
        exports.STATUSES.includes(body.status));
}
// Retry-After as an HTTP date: IMF-fixdate, RFC 850 or asctime.
const HTTP_DATES = [
    /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/,
    /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT$/,
    /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d{2}:\d{2}:\d{2} \d{4}$/,
];
/** Retry-After in seconds: delay-seconds, or an HTTP date; anything else is null. */
function retryAfterSeconds(value) {
    if (typeof value !== 'string')
        return null;
    const text = value.trim();
    if (/^\d+$/.test(text))
        return Number(text);
    if (!HTTP_DATES.some((form) => form.test(text)))
        return null;
    // asctime has no zone: it is GMT
    const at = Date.parse(/GMT$/.test(text) ? text : `${text} GMT`);
    return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - Date.now()) / 1000));
}
// The outcomes stopped only by `stopOnRemove`: a `valid` one is refused without saying so, or the answer would tell a
// stranger that the address is a known spam trap or complainer.
const STOPPED_BY_ACTION = new WeakSet();
/** The outcome of a result: `stop` lists the statuses that refuse, `stopOnRemove` adds the action `remove`. */
function judged(result, stop, stopOnRemove) {
    const byStatus = stop.includes(result.status) && !(result.status === 'unknown' && OUR_SIDE_REASONS.includes(result.reason));
    // an answer without an action, or with one we do not know, is never refused for it; nor is an unknown result
    const byAction = !byStatus && stopOnRemove && result.action === 'remove' && result.status !== 'unknown';
    const outcome = Object.freeze({ checked: true, stopped: byStatus || byAction, result, notChecked: null });
    if (byAction)
        STOPPED_BY_ACTION.add(outcome);
    return outcome;
}
function notChecked(why, details, stopped) {
    return Object.freeze({
        checked: false,
        stopped,
        result: null,
        notChecked: Object.freeze({
            why,
            code: details.code ?? null,
            httpStatus: details.httpStatus ?? null,
            requestId: details.requestId ?? null,
            retryAfterSeconds: details.retryAfterSeconds ?? null,
        }),
    });
}
/** The refusal for an outcome (whether or not it is stopped: the caller decides that). */
function refusalFor(cfg, outcome) {
    const why = outcome.notChecked?.why;
    const kind = outcome.result
        ? outcome.result.status
        : why === 'missing' || why === 'not_an_address'
            ? why
            : 'unavailable';
    const statusCode = kind === 'unavailable' ? 503 : cfg.statusCode;
    const message = (Object.hasOwn(cfg.messages, kind) ? cfg.messages[kind] : undefined) ?? exports.MESSAGES.valid;
    // a valid address refused only for its action: the answer says neither (`outcome.result` has both, for your code)
    const actionOnly = kind === 'valid' && STOPPED_BY_ACTION.has(outcome);
    const code = actionOnly ? 'email_refused' : `email_${kind}`;
    const status = outcome.result && !actionOnly ? outcome.result.status : null;
    const didYouMean = outcome.result && typeof outcome.result.did_you_mean === 'string' ? outcome.result.did_you_mean : null;
    const requestId = outcome.result
        ? typeof outcome.result.request_id === 'string'
            ? outcome.result.request_id
            : null
        : (outcome.notChecked?.requestId ?? null);
    return Object.freeze({
        statusCode,
        code,
        message,
        emailStatus: status,
        requestId,
        body: Object.freeze({ error: Object.freeze({ code, message, status, did_you_mean: didYouMean }) }),
    });
}
// Set beside OUTCOME_KEY: the module's config the outcome was made with, and the route options it was made under
// (undefined for none). Another check of the same request reuses the outcome only with the same config and options
// that read and decide alike: both plain, or the very same route options object (a decorated route's options are one
// frozen object, so a guard that runs twice on one route, global and per route or per controller and per route,
// checks and charges once).
const MADE_WITH_KEY = Symbol.for('email-validation.nestjs.outcome-config');
const MADE_UNDER_KEY = Symbol.for('email-validation.nestjs.outcome-route');
/**
 * True when a route's options change nothing (no `field`, `getEmail`, `stopStatuses`, `stopOnRemove`, `missing`,
 * `malformed`).
 */
function isPlainRoute(route) {
    return (route === undefined ||
        (route.field === undefined &&
            route.getEmail === undefined &&
            route.stop === undefined &&
            route.stopOnRemove === undefined &&
            route.missing === undefined &&
            route.malformed === undefined));
}
/**
 * Puts the outcome on the request: on `OUTCOME_KEY` (for `@EmailOutcome()` and a later check) and on `property`
 * (default `emailValidation`; a request whose field cannot be set keeps the outcome on `OUTCOME_KEY` only).
 */
function attachOutcome(req, cfg, outcome, route) {
    if (req === null || typeof req !== 'object')
        return;
    req[exports.OUTCOME_KEY] = outcome;
    req[MADE_WITH_KEY] = cfg;
    req[MADE_UNDER_KEY] = route;
    try {
        req[cfg.property] = outcome;
    }
    catch {
        // a getter-only field of the platform's request: the outcome stays reachable through @EmailOutcome()
    }
}
/** The outcome the guard or the middleware put on this request, or undefined when neither ran on it. */
function outcomeOf(req) {
    if (req === null || typeof req !== 'object')
        return undefined;
    return req[exports.OUTCOME_KEY];
}
/**
 * An earlier outcome of this request that a check with `route`'s options may use instead of checking again: only one
 * made by the same module, either with its own reading and rules for a route that changes neither, or under the very
 * same route options. Anything else is checked again (a route's own field, stop list or missing rule could otherwise
 * be skipped by what the client sends). An outcome with no address (`missing`, `not_an_address`) is never reused: it
 * made no call, and a later guard may find the address an earlier guard could not (a `getEmail` reading `req.user`
 * that a controller's own guard sets, or a lookup that failed once), so reading again is free and keeps the check.
 */
function reusableOutcome(req, cfg, route) {
    if (req === null || typeof req !== 'object' || req[MADE_WITH_KEY] !== cfg)
        return undefined;
    const earlier = req[MADE_UNDER_KEY];
    const same = isPlainRoute(route) ? isPlainRoute(earlier) : earlier === route;
    if (!same)
        return undefined;
    const outcome = req[exports.OUTCOME_KEY];
    const why = outcome?.notChecked?.why;
    return why === 'missing' || why === 'not_an_address' ? undefined : outcome;
}
