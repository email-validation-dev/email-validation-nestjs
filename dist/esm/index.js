// email-validation.org for NestJS: checks the email address of a request with the email-validation.org API before
// the route's handler runs (README.md).
export { DEFAULT_STOP_STATUSES, EU_BASE_URL, MESSAGES, STATUSES, US_BASE_URL, } from './core.js';
export { EMAIL_VALIDATION_OPTIONS, EMAIL_VALIDATION_ROUTE, EmailOutcome, EmailValidationException, EmailValidationGuard, EmailValidationMiddleware, EmailValidationModule, EmailValidationService, ValidateEmail, } from './nest.js';
export { VERSION } from './version.js';
