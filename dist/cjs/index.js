"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERSION = exports.ValidateEmail = exports.EmailValidationService = exports.EmailValidationModule = exports.EmailValidationMiddleware = exports.EmailValidationGuard = exports.EmailValidationException = exports.EmailOutcome = exports.EMAIL_VALIDATION_ROUTE = exports.EMAIL_VALIDATION_OPTIONS = exports.US_BASE_URL = exports.STATUSES = exports.MESSAGES = exports.EU_BASE_URL = exports.DEFAULT_STOP_STATUSES = void 0;
// email-validation.org for NestJS: checks the email address of a request with the email-validation.org API before
// the route's handler runs (README.md).
var core_ts_1 = require("./core.js");
Object.defineProperty(exports, "DEFAULT_STOP_STATUSES", { enumerable: true, get: function () { return core_ts_1.DEFAULT_STOP_STATUSES; } });
Object.defineProperty(exports, "EU_BASE_URL", { enumerable: true, get: function () { return core_ts_1.EU_BASE_URL; } });
Object.defineProperty(exports, "MESSAGES", { enumerable: true, get: function () { return core_ts_1.MESSAGES; } });
Object.defineProperty(exports, "STATUSES", { enumerable: true, get: function () { return core_ts_1.STATUSES; } });
Object.defineProperty(exports, "US_BASE_URL", { enumerable: true, get: function () { return core_ts_1.US_BASE_URL; } });
var nest_ts_1 = require("./nest.js");
Object.defineProperty(exports, "EMAIL_VALIDATION_OPTIONS", { enumerable: true, get: function () { return nest_ts_1.EMAIL_VALIDATION_OPTIONS; } });
Object.defineProperty(exports, "EMAIL_VALIDATION_ROUTE", { enumerable: true, get: function () { return nest_ts_1.EMAIL_VALIDATION_ROUTE; } });
Object.defineProperty(exports, "EmailOutcome", { enumerable: true, get: function () { return nest_ts_1.EmailOutcome; } });
Object.defineProperty(exports, "EmailValidationException", { enumerable: true, get: function () { return nest_ts_1.EmailValidationException; } });
Object.defineProperty(exports, "EmailValidationGuard", { enumerable: true, get: function () { return nest_ts_1.EmailValidationGuard; } });
Object.defineProperty(exports, "EmailValidationMiddleware", { enumerable: true, get: function () { return nest_ts_1.EmailValidationMiddleware; } });
Object.defineProperty(exports, "EmailValidationModule", { enumerable: true, get: function () { return nest_ts_1.EmailValidationModule; } });
Object.defineProperty(exports, "EmailValidationService", { enumerable: true, get: function () { return nest_ts_1.EmailValidationService; } });
Object.defineProperty(exports, "ValidateEmail", { enumerable: true, get: function () { return nest_ts_1.ValidateEmail; } });
var version_ts_1 = require("./version.js");
Object.defineProperty(exports, "VERSION", { enumerable: true, get: function () { return version_ts_1.VERSION; } });
