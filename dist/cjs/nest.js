"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailValidationModule = exports.EmailOutcome = exports.EmailValidationMiddleware = exports.EmailValidationGuard = exports.EmailValidationService = exports.EmailValidationException = exports.EMAIL_VALIDATION_ROUTE = exports.EMAIL_VALIDATION_OPTIONS = void 0;
exports.ValidateEmail = ValidateEmail;
// email-validation.org for NestJS: the module, the service, the guard with its route decorator, the middleware, the
// outcome's parameter decorator and the refusal's exception. The check itself is core.ts.
//
// Every constructor names its dependencies with @Inject(), so nothing here needs the app's `emitDecoratorMetadata`
// (the package is built once, and test runners that strip types without metadata load it too).
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const core_ts_1 = require("./core.js");
const builder = new common_1.ConfigurableModuleBuilder({ moduleName: 'EmailValidation' })
    .setClassMethodName('forRoot')
    .setExtras({ isGlobal: false }, (definition, extras) => ({
    ...definition,
    global: extras.isGlobal,
}))
    .build();
/** The injection token of the module's options (what `forRoot()` or `forRootAsync()`'s factory gave). */
exports.EMAIL_VALIDATION_OPTIONS = builder.MODULE_OPTIONS_TOKEN;
/** The metadata key `@ValidateEmail()` sets on a route or controller (its checked route options). */
exports.EMAIL_VALIDATION_ROUTE = 'email-validation:route';
/**
 * Thrown by the guard and the middleware to refuse a request (and by your code with `exceptionFor()`). NestJS's
 * exception layer answers it with `getStatus()` (422 by default, 503 for a check that could not be made with
 * `failOpen: false`) and `getResponse()`: `{ error: { code, message, status, did_you_mean } }`. Its message is one of
 * the fixed sentences: never the address, the key or our API's own error text. NestJS's default filter does not log
 * an HttpException; catch this class with your own exception filter to answer differently.
 */
class EmailValidationException extends common_1.HttpException {
    /**
     * `email_<status>`, `email_refused` (a `valid` address refused only for its action), `email_unavailable`,
     * `email_missing` or `email_not_an_address`.
     */
    code;
    /** The result's status, or null when there is no result or the code is `email_refused`. */
    emailStatus;
    /** Our API's request id, or null. */
    requestId;
    constructor(refusal) {
        super(refusal.body, refusal.statusCode);
        this.message = refusal.message;
        this.name = 'EmailValidationException';
        this.code = refusal.code;
        this.emailStatus = refusal.emailStatus;
        this.requestId = refusal.requestId;
    }
}
exports.EmailValidationException = EmailValidationException;
/**
 * The check, for your own code (and what the guard and the middleware use). One per module, so a pause after a 429
 * or 503 holds for all of them.
 */
let EmailValidationService = class EmailValidationService {
    #checker;
    constructor(options) {
        // a wrong option throws a TypeError here, when the app starts
        this.#checker = new core_ts_1.Checker((0, core_ts_1.configure)(options, new common_1.Logger('EmailValidation')));
    }
    /**
     * Checks an address you read yourself. `missing`, `malformed`, `stopStatuses` and `stopOnRemove` apply (the module's, or the ones
     * you pass); `outcome.stopped` says whether to refuse. Never throws for a check that cannot be made (fail open, or
     * `stopped` with `failOpen: false`); an option that is not valid throws a TypeError.
     */
    check(email, options) {
        return this.#checker.checkValue(email, options === undefined ? undefined : (0, core_ts_1.configureRoute)(options));
    }
    /**
     * Reads the address from a request (`field` or `getEmail`, the module's or the route's), checks it and puts the
     * outcome on the request (`req.emailValidation` or your `property`, and `@EmailOutcome()`). Never throws for a
     * check that cannot be made; an option that is not valid throws a TypeError.
     */
    async checkRequest(req, options) {
        const route = options === undefined ? undefined : (0, core_ts_1.configureRoute)(options);
        const outcome = await this.#checker.checkRequest(req, route);
        (0, core_ts_1.attachOutcome)(req, this.#checker.config, outcome, route);
        return outcome;
    }
    /**
     * The outcome of an earlier check of this request by this module, made with its own options when `options` change
     * nothing either, or under the very same route options; else (and always when the earlier one found no address)
     * checks the request as `checkRequest` does. The guard and the middleware use it, so one request is charged once.
     */
    async checkRequestOnce(req, options) {
        const route = options === undefined ? undefined : (0, core_ts_1.configureRoute)(options);
        return (0, core_ts_1.reusableOutcome)(req, this.#checker.config, route) ?? this.checkRequest(req, route);
    }
    /** The refusal for an outcome: its HTTP status, code, sentence and response body. */
    refusal(outcome) {
        return (0, core_ts_1.refusalFor)(this.#checker.config, outcome);
    }
    /** The exception that refuses a request the way the guard does: `throw service.exceptionFor(outcome)`. */
    exceptionFor(outcome) {
        return new EmailValidationException(this.refusal(outcome));
    }
};
exports.EmailValidationService = EmailValidationService;
exports.EmailValidationService = EmailValidationService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(exports.EMAIL_VALIDATION_OPTIONS))
], EmailValidationService);
/**
 * Checks the request's address before the route's handler runs (after middleware, before interceptors and pipes),
 * with the route's `@ValidateEmail()` options over the module's, and refuses it by throwing an
 * `EmailValidationException`. Use it through `@ValidateEmail()`. When the middleware already checked this request
 * and the route has no options of its own, the guard uses that outcome instead of checking again; a route with its
 * own options is checked again under them.
 */
let EmailValidationGuard = class EmailValidationGuard {
    #service;
    #reflector;
    constructor(service, reflector) {
        this.#service = service;
        this.#reflector = reflector;
    }
    async canActivate(context) {
        // HTTP only: a microservice, WebSocket or GraphQL handler goes through unchecked (use the service there)
        if (context.getType() !== 'http')
            return true;
        const req = context.switchToHttp().getRequest();
        const route = this.#reflector.getAllAndOverride(exports.EMAIL_VALIDATION_ROUTE, [
            context.getHandler(),
            context.getClass(),
        ]);
        const outcome = await this.#service.checkRequestOnce(req, route);
        if (outcome.stopped)
            throw this.#service.exceptionFor(outcome);
        return true;
    }
};
exports.EmailValidationGuard = EmailValidationGuard;
exports.EmailValidationGuard = EmailValidationGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(EmailValidationService)),
    __param(1, (0, common_1.Inject)(core_1.Reflector))
], EmailValidationGuard);
/**
 * A NestJS middleware that checks the request's address with the module's options and refuses it by throwing an
 * `EmailValidationException` (NestJS's exception layer answers it, as for the guard). Apply it in a module's
 * `configure(consumer)`: `consumer.apply(EmailValidationMiddleware).forRoutes({ path: 'signup', method:
 * RequestMethod.POST })`. It reads the parsed body, which NestJS's Express platform has parsed before any module
 * middleware runs (its default `bodyParser`).
 */
let EmailValidationMiddleware = class EmailValidationMiddleware {
    #service;
    constructor(service) {
        this.#service = service;
    }
    async use(req, _res, next) {
        const outcome = await this.#service.checkRequestOnce(req);
        if (outcome.stopped)
            throw this.#service.exceptionFor(outcome);
        next();
    }
};
exports.EmailValidationMiddleware = EmailValidationMiddleware;
exports.EmailValidationMiddleware = EmailValidationMiddleware = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(EmailValidationService))
], EmailValidationMiddleware);
/**
 * Checks the address of this route's requests (or every route of a controller) before the handler runs:
 * `@ValidateEmail()` reads `body.email`; `@ValidateEmail({ field: 'contact' })`, `getEmail`, `stopStatuses`,
 * `stopOnRemove`, `missing` and `malformed` override the module's for this route. A wrong option throws a TypeError
 * when the class is defined.
 */
function ValidateEmail(options) {
    return (0, common_1.applyDecorators)((0, common_1.SetMetadata)(exports.EMAIL_VALIDATION_ROUTE, (0, core_ts_1.configureRoute)(options)), (0, common_1.UseGuards)(EmailValidationGuard));
}
/**
 * The outcome of this request's check, as a handler parameter: `@EmailOutcome() outcome: EmailValidationOutcome`.
 * Null when neither the guard nor the middleware ran on the request.
 */
exports.EmailOutcome = (0, common_1.createParamDecorator)((_data, context) => (0, core_ts_1.outcomeOf)(context.switchToHttp().getRequest()) ?? null);
/**
 * `EmailValidationModule.forRoot({ apiKey, … })` or `.forRootAsync({ imports, inject, useFactory })`. Provides and
 * exports `EmailValidationService`, `EmailValidationGuard` and `EmailValidationMiddleware`.
 */
let EmailValidationModule = class EmailValidationModule extends builder.ConfigurableModuleClass {
};
exports.EmailValidationModule = EmailValidationModule;
exports.EmailValidationModule = EmailValidationModule = __decorate([
    (0, common_1.Module)({
        providers: [EmailValidationService, EmailValidationGuard, EmailValidationMiddleware],
        exports: [EmailValidationService, EmailValidationGuard, EmailValidationMiddleware],
    })
], EmailValidationModule);
