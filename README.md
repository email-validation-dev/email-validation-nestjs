# email-validation.org for NestJS

A NestJS module that checks the email address of a request with the [email-validation.org](https://email-validation.org/)
API before your route's handler runs. It refuses the request when the result's status is one you chose to stop
(`invalid` and `disposable` by default) and gives your handler the check's outcome, so it can use the result without
a second call. **If our API is slow, down, out of credits or rate limited, the request goes on** (fail open), and the
handler can see why.

```ts
@Post('signup')
@ValidateEmail()
signup(@Body() body: SignupDto, @EmailOutcome() outcome: EmailValidationOutcome) { /* … */ }
```

Four forms, one check: a **guard** with its route decorator `@ValidateEmail()`, a **middleware**
(`EmailValidationMiddleware`), a **service** (`EmailValidationService`) to call the check yourself, and the
**parameter decorator** `@EmailOutcome()` that hands the outcome to the handler. NestJS 12 and 11, ESM and CommonJS,
with TypeScript types. No dependencies besides NestJS itself (Node.js's own `fetch` sends one `POST /v1/validate` per
checked request).

**Tested with:** NestJS 12.5.0 (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`: the development
lockfile) on the Express platform, and NestJS 11.2.10, on Node.js 24.22.3. On 2026-11-17 the
quickstart also ran as written in an app made by Nest CLI 12.0.13 (NestJS 12.5.1, ESM, TypeScript 6.0.3), with the
package from its packed tarball, answering the `curl` lines below as shown (our API: a local stub);
the same app ran a global guard with a route's own options, the middleware and the service, one check per request. **Not tested:**
the Fastify platform.

**Platform docs read on 2026-11-18** (NestJS's own: [First steps](https://docs.nestjs.com/first-steps), [Migration
guide](https://docs.nestjs.com/migration-guide), [Middleware](https://docs.nestjs.com/middleware),
[Guards](https://docs.nestjs.com/guards), [Execution context](https://docs.nestjs.com/fundamentals/execution-context),
[Configuration](https://docs.nestjs.com/techniques/configuration), [Dynamic
modules](https://docs.nestjs.com/fundamentals/dynamic-modules)): NestJS 12 is current (its migration guide covers 11 to
12); `nest new` (ESM by default, `main.ts` ending in `await bootstrap();`), `MiddlewareConsumer` with `forRoutes({ path,
method: RequestMethod.POST })`, guards running after all middleware, `APP_GUARD`, `Reflector.getAllAndOverride`,
`ConfigModule` and the `forRootAsync({ imports, inject, useFactory })` shape are as this README uses them. Node.js, by
the docs: NestJS 12 needs 20.19 or newer, or 22.12 or newer on the 22.x line, and the `nest` CLI that creates the app
needs 22.22.3+, 24.15+ or 26+.

## Quickstart

1. Create an API key on the [API keys page](https://email-validation.org/app/api-keys/) (the default permission
   **Validate addresses** is enough; a daily credit cap is wise).
2. Install the package in your NestJS app:

   ```bash
   npm install @email-validation/nestjs
   ```

3. Import the module with your key. `src/app.module.ts`:

   ```ts
   import { Module } from '@nestjs/common';
   import { EmailValidationModule } from '@email-validation/nestjs';
   import { SignupController } from './signup.controller.js';

   @Module({
     imports: [EmailValidationModule.forRoot({ apiKey: process.env.EV_API_KEY, stopOnRemove: true })],
     controllers: [SignupController],
   })
   export class AppModule {}
   ```

4. Put `@ValidateEmail()` on the routes where people enter an address. `src/signup.controller.ts`:

   ```ts
   import { Controller, Post } from '@nestjs/common';
   import { EmailOutcome, type EmailValidationOutcome, ValidateEmail } from '@email-validation/nestjs';

   @Controller()
   export class SignupController {
     @Post('signup')
     @ValidateEmail()
     signup(@EmailOutcome() outcome: EmailValidationOutcome) {
       // outcome: the check's result, or why there is none
       return { created: true, status: outcome.result?.status ?? null };
     }
   }
   ```

   `src/main.ts` stays as `nest new` made it. Below is its CommonJS form; Nest CLI 12 makes an ESM app whose last line
   is `await bootstrap();`, which runs the same:

   ```ts
   import { NestFactory } from '@nestjs/core';
   import { AppModule } from './app.module.js';

   async function bootstrap() {
     const app = await NestFactory.create(AppModule);
     await app.listen(process.env.PORT ?? 3000);
   }
   bootstrap();
   ```

5. Build and start it with your key in the environment (never in code): `EV_API_KEY=… npm run start`.

Try it with the free test addresses (they cost no credit and contact no mail server):

```bash
curl -s localhost:3000/signup -H 'content-type: application/json' -d '{"email":"accepted@sandbox.email-validation.org"}'
# {"created":true,"status":"valid"}
curl -s localhost:3000/signup -H 'content-type: application/json' -d '{"email":"no_mailbox@sandbox.email-validation.org"}'
# {"error":{"code":"email_invalid","message":"This address cannot receive email. Please check it for typos.","status":"invalid","did_you_mean":null}}
curl -s localhost:3000/signup -H 'content-type: application/json' -d '{"email":"disposable@sandbox.email-validation.org"}'
# {"error":{"code":"email_disposable","message":"Please use a permanent email address, not a disposable one.","status":"disposable","did_you_mean":null}}
```

The second and third answer with HTTP 422, and the route's handler does not run.

The relative imports end in `.js`, which both a CommonJS NestJS app and an ESM one (`"type": "module"`, NestJS 12)
compile and run as written; the package itself has an ESM and a CommonJS build, and Node.js picks the one your app
loads.

## The four forms

### The guard: `@ValidateEmail()`

`@ValidateEmail()` on a route (or on a controller, for all its routes) runs `EmailValidationGuard` before the handler:
after middleware, before interceptors and pipes, so the address is checked before your `ValidationPipe` sees the body.
It reads `body.email` by default; its options override the module's for that route:

```ts
@ValidateEmail({ field: 'work_email' })                                   // another body field
@ValidateEmail({ getEmail: (req) => req.query.email })                    // ?email=…
@ValidateEmail({ getEmail: async (req) => (await invites.find(req.params.id))?.email })  // a lookup
@ValidateEmail({ stopStatuses: ['invalid', 'disposable', 'catch_all'] })  // stricter here
@ValidateEmail({ missing: 'refuse' })                                     // an address is required here
```

Route options are `field`, `getEmail`, `stopStatuses`, `stopOnRemove`, `missing` and `malformed`; everything else is the module's. A
wrong option throws a `TypeError` when the controller class is defined. A route's `@ValidateEmail()` replaces its
controller's options entirely (NestJS's `Reflector.getAllAndOverride`; nothing is merged). As a global guard
(`{ provide: APP_GUARD, useClass: EmailValidationGuard }` in a module's providers) it checks every HTTP route with the
module's options, or a decorated route's own; routes whose body has no address go on unchecked (`missing`). NestJS
runs the guard once per place it is set (global, controller, route), and with one module a request is still checked
and charged once.

### The middleware: `EmailValidationMiddleware`

A NestJS class middleware: apply it in a module's `configure()`, for the routes that take an address.

```ts
import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { EmailValidationMiddleware, EmailValidationModule } from '@email-validation/nestjs';

@Module({
  imports: [EmailValidationModule.forRoot({ apiKey: process.env.EV_API_KEY, stopOnRemove: true })],
  controllers: [SignupController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(EmailValidationMiddleware).forRoutes({ path: 'signup', method: RequestMethod.POST });
  }
}
```

It uses the module's options only (middleware has no route metadata to read; use the guard for per-route options)
and refuses by throwing the same `EmailValidationException`, which NestJS's exception layer answers as for the guard.
It reads the parsed body: on the Express platform NestJS registers its JSON and URL-encoded body parsers before any
module middleware (its default `bodyParser: true`); with `bodyParser: false`, register a parser before it or pass
`getEmail`. When the guard also runs on a request the middleware checked, and the route's `@ValidateEmail()` has no
options of its own, the guard uses the middleware's outcome instead of checking again (one credit); a route with its
own `field`, `getEmail`, `stopStatuses`, `stopOnRemove`, `missing` or `malformed` is checked again under them, so what the client
leaves out of `body.email` cannot skip the route's own check. Two middleware applications on one request also check
once.

### Multipart forms (file uploads)

NestJS parses a `multipart/form-data` body in a file interceptor (`FileInterceptor`, `AnyFilesInterceptor`), which
runs after guards and middleware: when the guard or the middleware runs, `req.body` is not there yet, so the address
counts as missing (and the default `missing: 'next'` lets the request go on unchecked). The first such request logs
one warning saying so. For a form with an upload, check the address in the handler, after the interceptor:

```ts
@Post('profile')
@UseInterceptors(FileInterceptor('avatar'))
async profile(@Body('email') email: unknown) {
  const outcome = await this.emails.check(email);
  if (outcome.stopped) throw this.emails.exceptionFor(outcome);
  // …
}
```

or put `@ValidateEmail({ missing: 'refuse' })` on the route to refuse it rather than let it through unchecked.

### The service: `EmailValidationService`

To check an address in your own code (a background job, a GraphQL resolver, a form with two addresses):

```ts
@Injectable()
export class NewsletterService {
  constructor(private readonly emails: EmailValidationService) {}

  async subscribe(email: string) {
    const outcome = await this.emails.check(email, { stopStatuses: ['invalid', 'disposable', 'catch_all'] });
    if (outcome.stopped) throw this.emails.exceptionFor(outcome); // 422, the same body as the guard's
    // … outcome.result holds the API's result, or null with outcome.notChecked saying why
  }
}
```

`check(value, options?)` applies `missing`, `malformed`, `stopStatuses` and `stopOnRemove` (the module's, or the ones passed) and never
throws for a check that cannot be made. `checkRequest(req, options?)` reads the address from a request as the guard
does and puts the outcome on it; `checkRequestOnce(req, options?)` does the same unless this module already checked
the request with its own options and `options` change nothing (what the guard and the middleware use). `refusal(outcome)` gives the refusal's status, code, sentence and body without
throwing. The constructor above relies on your app's `emitDecoratorMetadata` (on in `nest new` projects); the package's
own classes name their dependencies with `@Inject()` and need it nowhere.

### The outcome: `@EmailOutcome()`

`@EmailOutcome() outcome: EmailValidationOutcome` in a handler gives the outcome the guard or the middleware put on
the request (null when neither ran). It is also on the request as `req.emailValidation` (or your `property`).

```ts
interface EmailValidationOutcome {
  checked: boolean;        // our API answered with a result
  stopped: boolean;        // the request was refused (your handler only sees false)
  result: ValidationResult | null;   // the API's result as it sent it: status, reason, action, did_you_mean, …
  notChecked: null | { why, code, httpStatus, requestId, retryAfterSeconds };
}
```

`notChecked.why` is `missing` or `not_an_address` (no address to check), `no_api_key`, `base_url_not_allowed`,
`base_url_empty`, `timeout`, `network_error`, `rate_limited` (a 429 or 503 answer), `paused` (see below), `api_error`
(any other error answer; `code` is ours: `insufficient_credits`, `unauthorized`, `forbidden`, `key_daily_cap`, …),
`unexpected_response` (a redirect, or a 2xx that is not a result) or `internal_error`.

### Not offered: a pipe, a class-validator constraint, an interceptor

- **A pipe** (`@Body('email', EmailPipe)`) sees only the value, not the request, so it could not hand the handler the
  outcome without a second call; the guard covers the per-route form.
- **A class-validator constraint** (`@IsDeliverable()` on a DTO field) can fail open, but `class-validator` would be a
  new dependency, its async constraints reach NestJS's injector only through `useContainer()`, and its errors are
  shaped by your `ValidationPipe`, not by this package; the outcome would not reach the handler either. Left out
  rather than offered half-way.
- **An interceptor** runs after guards and would add nothing the guard does not do.

## The module

```ts
EmailValidationModule.forRoot({
  apiKey: process.env.EV_API_KEY,
  stopStatuses: ['invalid', 'disposable'],
  stopOnRemove: true,
})

EmailValidationModule.forRootAsync({
  isGlobal: true,                      // its exports in every module (default false)
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    apiKey: config.get('EV_API_KEY'),
    baseUrl: config.get('EV_BASE_URL'),
    stopOnRemove: true,
  }),
})
```

`forRootAsync` also takes `useClass` or `useExisting` (a class with `create()` returning the options), as every module
built with NestJS's `ConfigurableModuleBuilder` does. The module provides and exports `EmailValidationService`,
`EmailValidationGuard` and `EmailValidationMiddleware`. A feature module whose controllers use `@ValidateEmail()` needs
the configured module: `isGlobal: true` (simplest), or the `AppModule` re-exporting what `forRoot()` returned, or its
own `forRoot()` (a second module, with its own pause); importing the bare `EmailValidationModule` class fails
NestJS's dependency resolution, as it carries no options. One module keeps one check (and one pause after a 429 or
503) for its guard, middleware and service.

## Options

All optional. A mistake in an option throws a `TypeError` when the app starts (the message names the option, never
its value), never on a request.

| Option | Default | |
|---|---|---|
| `apiKey` | the `EV_API_KEY` environment variable, read on each check | your API key, read on the server only |
| `baseUrl` | `EV_BASE_URL`, else `https://api.email-validation.org` | `EU_BASE_URL` (`https://api-eu.email-validation.org`) for EU data residency, the same key. Only our two hosts (plain `http://` only to `localhost`, `127.0.0.1` or `[::1]`, for a local stub): the key is never sent anywhere else. A wrong `EV_BASE_URL` sends nothing and `failOpen` decides. An `EV_BASE_URL` that is set but empty or blank sends nothing (`base_url_empty`, and `failOpen` decides), never the US default. |
| `field` | `'email'` | the field of the parsed body holding the address (own properties only) |
| `getEmail` | none | `(req) => value` or `async (req) => value`: reads the address from anywhere; replaces `field` |
| `stopStatuses` | `['invalid', 'disposable']` | the statuses that refuse the request, from `valid`, `invalid`, `catch_all`, `unknown`, `disposable`; `[]` refuses nothing (the outcome still reaches the handler) |
| `stopOnRemove` | `false` | `true`, as in the quickstart, also refuses every result with the action `remove`, whatever its status and whatever `stopStatuses` says: a known spam trap or complainer is `valid` with `remove`. An `unknown` result is never refused by it |
| `failOpen` | `true` | a check that cannot be made lets the request go on; `false` refuses it with 503 `email_unavailable` |
| `missing` | `'next'` | no address (absent, `null` or blank): `'next'` lets the request go on so your own validation answers it; `'refuse'` answers 422 `email_missing` |
| `malformed` | `'refuse'` | a value that is there but is not an address (see below): `'refuse'` answers 422 `email_not_an_address`; `'next'` lets the request go on |
| `timeout` | `5` | seconds our API may spend on the check (5 to 15; a slower check comes back `unknown`, reason `timeout`, free) |
| `clientTimeout` | `8`, or `timeout` + 3 when that is more | seconds to wait for our answer, body included |
| `statusCode` | `422` | the HTTP status of a refusal, 400 to 499 (a check that could not be made with `failOpen: false` is always 503) |
| `messages` | below | replaces a refusal's sentence: `{ invalid: '…', disposable: '…', catch_all, unknown, valid, unavailable, missing, not_an_address }` |
| `property` | `'emailValidation'` | where the outcome goes on the request (`@EmailOutcome()` finds it either way); not one of the request's own fields (`body`, `query`, `params`, `headers`, `user`, `path`, `file`, …: those throw at start-up) |
| `logger` | NestJS's `Logger`, context `EmailValidation` | an object with `warn(line)`; `false` logs nothing |
| `fetch` | the global `fetch` | the `fetch` used for our API (a proxy-aware one, or a test's stub); one that ignores the abort signal is still given up on after `clientTimeout` |

The default sentences (`MESSAGES`): `invalid` "This address cannot receive email. Please check it for typos.",
`disposable` "Please use a permanent email address, not a disposable one.", `catch_all` "We could not confirm that
this address can receive email. Please use another address.", `unknown` "We could not confirm that this address can
receive email. Please try again or use another address.", `valid` "Please use a different email address.",
`unavailable` "We could not check this address right now. Please try again in a moment.", `missing` "Please enter your
email address.", `not_an_address` "Please enter a valid email address." They never show our API's own error text.

## What it does

- **One check, never retried.** `POST /v1/validate` with `{ email, timeout }` (the address trimmed, nothing else of
  the request), `Authorization: Bearer <key>`, `User-Agent: email-validation-nestjs/1.2.0`, redirects never followed.
  A check is never retried: it may already have been charged, and the person is waiting.
- **Which statuses refuse.** `invalid` (the mailbox cannot receive mail) and `disposable` (throwaway inboxes) by
  default; `catch_all` and `unknown` are usually real people and pass unless you add them. An `unknown` result whose
  reason is `timeout` or `internal_error` (our side could not finish) never refuses, even with `unknown` listed.
- **Fail open.** Every reason in `notChecked.why` that is not about the address lets the request go on (with
  `failOpen: false`, a 503 `email_unavailable` refusal) and logs one warning line through NestJS's `Logger`: the
  reason, our error code, the HTTP status and the request id. A logger that throws, or whose `warn` returns a
  rejected promise, never breaks a request.
- **Pause after 429 and 503.** After a rate-limit or service-unavailable answer (not `key_daily_cap`), no check is
  sent until `Retry-After` has passed (seconds or an HTTP date; 30 seconds without one; at most 300), and requests in
  the pause go on unchecked (`why: 'paused'`, not logged again).
- **Missing or not an address.** `undefined`, `null`, an empty or blank string is *missing*: `missing` decides, and by
  default the request goes on and your own validation (a `ValidationPipe` with `@IsEmail()`, say) answers it. A value
  that is there but is not a string (an array from `{"email":["…"]}` or `email[]=…` in a form, an object, a number),
  longer than 254 characters, or not shaped `x@y` is *not an address*: `malformed` decides, and by default the request
  is refused with 422 `email_not_an_address`, because an app that turns an array back into a string would otherwise
  store an address that was never checked. Neither is sent (no credit), and nothing is logged.
- **Refusals** are an `EmailValidationException` (an `HttpException`): NestJS's exception layer answers it with
  `getStatus()` (422, or `statusCode`) and `getResponse()`: `{ error: { code, message, status, did_you_mean } }`, with
  `code` `email_<status>`, `email_refused` (refused only by `stopOnRemove`; `status` is null), `email_unavailable`,
  `email_missing` or `email_not_an_address`; `did_you_mean` is the API's
  suggested correction of a likely typo, or null. The exception also has `code`, `emailStatus` and `requestId`.
  NestJS's default filter does not log an `HttpException`.
- **Never logged.** No log line or exception message holds the address or the key; the key goes only into the
  `Authorization` header of a request to our API. The refusal's response body holds no address either, except
  `did_you_mean`, the API's suggested correction (an address built from the one entered): an exception filter of
  yours that logs `getResponse()` would log it. The outcome's `result` holds the API's result, address included: it
  is yours, so do not log it whole if your logs must not hold addresses.
- **Cost.** Each completed check costs one credit; `unknown` results, malformed addresses and the test addresses on
  `sandbox.email-validation.org` are free. Unlike our Django, Laravel and Rails integrations there is no result cache
  (NestJS has no standard one), so a form sent again is checked again.
- **HTTP only.** On a microservice, WebSocket or GraphQL handler the guard lets the call through unchecked (there is
  no HTTP body to read; as `APP_GUARD` that means every GraphQL resolver passes); use the service there.

## Your own refusal

Catch `EmailValidationException` with an exception filter to answer differently (a page, another JSON shape):

```ts
@Catch(EmailValidationException)
export class EmailRefusalFilter implements ExceptionFilter {
  catch(exception: EmailValidationException, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(400).json({ message: exception.message, code: exception.code });
  }
}
```

## Platforms and versions

- **Express platform** (`@nestjs/platform-express`, NestJS's default): tested, every form.
- **Fastify platform:** not tested. The guard, the service and `@EmailOutcome()` use only what NestJS gives every
  platform (the request's parsed `body`, read after middleware). Do not use the middleware there: NestJS's Fastify
  adapter runs module middleware on the raw Node.js request before Fastify parses the body (not tested here), so it
  would see no address. Try the guard on Fastify before relying on it.
- **NestJS 12** (ESM packages) and **NestJS 11** (CommonJS packages): the package's `exports` give an `import` an ESM
  build and a `require` a CommonJS build of the same code, so a NestJS 11 app tested with Jest loads it without
  `require(esm)`. Load it one way per process: if both builds were loaded, there would be two
  `EmailValidationException` classes, and a `@Catch()` of one would miss the other. Peer dependencies: `@nestjs/common` and
  `@nestjs/core` `^11.2.10 || ^12.5.0`, `reflect-metadata`, and `@nestjs/platform-express` in the same range if your app
  uses it.
  Node.js 20.19 or newer, or 22.12 or newer on the 22.x line (NestJS 12's floor; its `nest` CLI needs 22.22.3+,
  24.15+ or 26+); only Node.js 24.22.3 was run.
- **TypeScript:** the decorators are NestJS's (`experimentalDecorators`, as `nest new` sets it). The quickstart's
  files are compiled in the tests with those settings (`emitDecoratorMetadata` on) as CommonJS and as ESM.

**Have a NestJS 11 older than 11.2.10, or a 12 older than 12.5.0? Update it:
`npm install @nestjs/common@12 @nestjs/core@12 @nestjs/platform-express@12` (or `@11` for each), and your other
`@nestjs/…` packages with them.** Older versions have [published
weaknesses](https://github.com/nestjs/nest/security/advisories) of high severity, in NestJS itself and not in this
package.

## Why it calls the API itself, not through our JavaScript SDK

The SDK (`@email-validation/sdk`) is ESM only and needs Node.js 24; NestJS 11 apps are CommonJS (often tested with
Jest) and NestJS 12 supports Node.js 20.19. The module needs one call, so it makes it with Node.js's own `fetch` and
adds no dependency, with the same rules the SDK keeps: the key only to our two hosts, redirects never followed, one
timeout covering the whole answer, no retries, nothing logged but codes and request ids. The check is the same code
and the same options, defaults and sentences as our other framework packages, so they answer alike.

## Licence

MIT: see [LICENSE](LICENSE) (copyright Email Validation LLC).
