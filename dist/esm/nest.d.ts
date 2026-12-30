import { type CanActivate, type ExecutionContext, HttpException, type NestMiddleware } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AnyRequest, type EmailValidationOptions, type EmailValidationOutcome, type Refusal, type RouteOptions, type Status } from './core.ts';
/** `forRoot({ …, isGlobal: true })` makes the module's exports available in every module (default false). */
export interface EmailValidationModuleExtras {
    isGlobal?: boolean;
}
declare const builder: import("@nestjs/common").ConfigurableModuleHost<EmailValidationOptions, "forRoot", "create", EmailValidationModuleExtras>;
/** The injection token of the module's options (what `forRoot()` or `forRootAsync()`'s factory gave). */
export declare const EMAIL_VALIDATION_OPTIONS: string | symbol;
/** The options `forRootAsync()` takes: `imports`, `inject` and one of `useFactory`, `useClass`, `useExisting`. */
export type EmailValidationModuleAsyncOptions = typeof builder.ASYNC_OPTIONS_TYPE;
/** The options `forRoot()` takes: the module's options and `isGlobal`. */
export type EmailValidationModuleOptions = typeof builder.OPTIONS_TYPE;
/** The metadata key `@ValidateEmail()` sets on a route or controller (its checked route options). */
export declare const EMAIL_VALIDATION_ROUTE = "email-validation:route";
/**
 * Thrown by the guard and the middleware to refuse a request (and by your code with `exceptionFor()`). NestJS's
 * exception layer answers it with `getStatus()` (422 by default, 503 for a check that could not be made with
 * `failOpen: false`) and `getResponse()`: `{ error: { code, message, status, did_you_mean } }`. Its message is one of
 * the fixed sentences: never the address, the key or our API's own error text. NestJS's default filter does not log
 * an HttpException; catch this class with your own exception filter to answer differently.
 */
export declare class EmailValidationException extends HttpException {
    /**
     * `email_<status>`, `email_refused` (a `valid` address refused only for its action), `email_unavailable`,
     * `email_missing` or `email_not_an_address`.
     */
    readonly code: string;
    /** The result's status, or null when there is no result or the code is `email_refused`. */
    readonly emailStatus: Status | null;
    /** Our API's request id, or null. */
    readonly requestId: string | null;
    constructor(refusal: Refusal);
}
/**
 * The check, for your own code (and what the guard and the middleware use). One per module, so a pause after a 429
 * or 503 holds for all of them.
 */
export declare class EmailValidationService {
    #private;
    constructor(options: EmailValidationOptions);
    /**
     * Checks an address you read yourself. `missing`, `malformed`, `stopStatuses` and `stopOnRemove` apply (the module's, or the ones
     * you pass); `outcome.stopped` says whether to refuse. Never throws for a check that cannot be made (fail open, or
     * `stopped` with `failOpen: false`); an option that is not valid throws a TypeError.
     */
    check(email: unknown, options?: Pick<RouteOptions, 'stopStatuses' | 'stopOnRemove' | 'missing' | 'malformed'>): Promise<EmailValidationOutcome>;
    /**
     * Reads the address from a request (`field` or `getEmail`, the module's or the route's), checks it and puts the
     * outcome on the request (`req.emailValidation` or your `property`, and `@EmailOutcome()`). Never throws for a
     * check that cannot be made; an option that is not valid throws a TypeError.
     */
    checkRequest(req: AnyRequest, options?: RouteOptions): Promise<EmailValidationOutcome>;
    /**
     * The outcome of an earlier check of this request by this module, made with its own options when `options` change
     * nothing either, or under the very same route options; else (and always when the earlier one found no address)
     * checks the request as `checkRequest` does. The guard and the middleware use it, so one request is charged once.
     */
    checkRequestOnce(req: AnyRequest, options?: RouteOptions): Promise<EmailValidationOutcome>;
    /** The refusal for an outcome: its HTTP status, code, sentence and response body. */
    refusal(outcome: EmailValidationOutcome): Refusal;
    /** The exception that refuses a request the way the guard does: `throw service.exceptionFor(outcome)`. */
    exceptionFor(outcome: EmailValidationOutcome): EmailValidationException;
}
/**
 * Checks the request's address before the route's handler runs (after middleware, before interceptors and pipes),
 * with the route's `@ValidateEmail()` options over the module's, and refuses it by throwing an
 * `EmailValidationException`. Use it through `@ValidateEmail()`. When the middleware already checked this request
 * and the route has no options of its own, the guard uses that outcome instead of checking again; a route with its
 * own options is checked again under them.
 */
export declare class EmailValidationGuard implements CanActivate {
    #private;
    constructor(service: EmailValidationService, reflector: Reflector);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
/**
 * A NestJS middleware that checks the request's address with the module's options and refuses it by throwing an
 * `EmailValidationException` (NestJS's exception layer answers it, as for the guard). Apply it in a module's
 * `configure(consumer)`: `consumer.apply(EmailValidationMiddleware).forRoutes({ path: 'signup', method:
 * RequestMethod.POST })`. It reads the parsed body, which NestJS's Express platform has parsed before any module
 * middleware runs (its default `bodyParser`).
 */
export declare class EmailValidationMiddleware implements NestMiddleware {
    #private;
    constructor(service: EmailValidationService);
    use(req: AnyRequest, _res: unknown, next: (error?: unknown) => void): Promise<void>;
}
/**
 * Checks the address of this route's requests (or every route of a controller) before the handler runs:
 * `@ValidateEmail()` reads `body.email`; `@ValidateEmail({ field: 'contact' })`, `getEmail`, `stopStatuses`,
 * `stopOnRemove`, `missing` and `malformed` override the module's for this route. A wrong option throws a TypeError
 * when the class is defined.
 */
export declare function ValidateEmail(options?: RouteOptions): ClassDecorator & MethodDecorator;
/**
 * The outcome of this request's check, as a handler parameter: `@EmailOutcome() outcome: EmailValidationOutcome`.
 * Null when neither the guard nor the middleware ran on the request.
 */
export declare const EmailOutcome: () => ParameterDecorator;
/**
 * `EmailValidationModule.forRoot({ apiKey, … })` or `.forRootAsync({ imports, inject, useFactory })`. Provides and
 * exports `EmailValidationService`, `EmailValidationGuard` and `EmailValidationMiddleware`.
 */
export declare class EmailValidationModule extends builder.ConfigurableModuleClass {
}
export {};
