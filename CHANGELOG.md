# Changelog

All notable changes to email-validation.org for NestJS. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package uses [Semantic Versioning](https://semver.org/).

## [1.2.1] - 2027-01-01

- The instructions in the download now install the package from npm. No change in the code. Please update to
  1.2.1.

## [1.2.0] - 2026-12-29

### Added

- `stopOnRemove`: also refuses every address whose result has the action `remove`, whatever its status and whatever
  `stopStatuses` says. A known spam trap or complainer is `valid` with the action `remove`; the person gets the code
  `email_refused` and a neutral sentence. An `unknown` result is never refused by it. It is off unless you set it, so
  an update alone refuses nobody else. To turn it on: `EmailValidationModule.forRoot({ stopOnRemove: true })`, as the
  quickstart now does, or `@ValidateEmail({ stopOnRemove: true })` for one route.

## [1.1.1] - 2026-12-22

### Security

- Security fixes. Please update to 1.1.1.

### Changed

- Needs NestJS 11.2.10 or later, or 12.5.0 or later: the peer range is `^11.2.10 || ^12.5.0` for `@nestjs/common` and
  `@nestjs/core` (was `^11.0.0 || ^12.0.0`), and for `@nestjs/platform-express` if your app uses it. On an older one,
  run `npm install @nestjs/common@12 @nestjs/core@12 @nestjs/platform-express@12` (or `@11` for each), and your other
  `@nestjs/…` packages with them. This package's code is unchanged.

## [1.1.0] - 2026-12-19

### Security

- Security fixes. Please update to 1.1.0. With an `EV_BASE_URL` that is set but empty or blank no check is made, and
  `failOpen` decides: unset it or give an endpoint. New `notChecked.why` value: `base_url_empty`.

## [1.0.0] - 2026-11-27

### Added

- `EmailValidationModule.forRoot(options)` and `.forRootAsync({ imports, inject, useFactory | useClass | useExisting,
  isGlobal })`, providing and exporting the service, the guard and the middleware.
- `@ValidateEmail(options?)`: `EmailValidationGuard` on a route or controller, checking the request's address
  (`body.email` by default; `field` or `getEmail`, sync or async, for anything else) with one `POST /v1/validate`
  before the handler runs; per-route `field`, `getEmail`, `stopStatuses`, `missing` and `malformed`.
- `EmailValidationMiddleware`, a NestJS class middleware for `consumer.apply(…).forRoutes(…)`, with the module's
  options; the guard reuses its outcome on the same request only when the route has no options of its own.
- `EmailValidationService`: `check(value, options?)`, `checkRequest(req, options?)`, `checkRequestOnce(req,
  options?)`, `refusal(outcome)` and `exceptionFor(outcome)`.
- One warning per kind for a request whose body was not parsed before the check (multipart forms named), none for a
  request without a body.
- `@EmailOutcome()`, the outcome as a handler parameter (`checked`, `stopped`, `result`, `notChecked`), also on
  `req.emailValidation` (`property`).
- Refusals as `EmailValidationException` (an `HttpException`): `statusCode` (default 422) with
  `{ error: { code, message, status, did_you_mean } }`; sentences replaceable with `messages`; default stop list
  `invalid` and `disposable`, never an `unknown` whose reason is our side's.
- Fail open (`failOpen`, default true) for a timeout, no connection, any error answer, no key or a wrong
  `EV_BASE_URL`, with one warning line through NestJS's `Logger` holding codes and the request id only; no retries; a
  pause after 429 and 503 until `Retry-After` (at most 300 seconds); `timeout` (default 5 s, sent to the API) and
  `clientTimeout` (default 8 s, or `timeout` + 3 when more).
- Missing and malformed addresses never sent: `missing` (default `'next'`) and `malformed` (default `'refuse'`, 422).
- The key from `apiKey` or `EV_API_KEY`, the host from `baseUrl` or `EV_BASE_URL` (our US or EU host only); an ESM and
  a CommonJS build with TypeScript types; no dependencies besides NestJS.
