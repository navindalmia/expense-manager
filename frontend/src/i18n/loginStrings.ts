/**
 * Strings for the login / signup screen.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  validation: 'Validation',
  emailRequired: 'Email is required',
  emailInvalid: 'Please enter a valid email',
  passwordRequired: 'Password is required',
  nameRequired: 'Name is required',
  passwordTooShort: 'Password must be at least 8 characters',
  passwordNeedsUppercase: 'Password must contain uppercase letter',
  passwordNeedsNumber: 'Password must contain a number',
  passwordNeedsSpecial: 'Password must contain special character (!@#$%^&*)',
  error: 'Error',
  appTitle: 'Expense Manager',
  createAccount: 'Create Account',
  welcomeBack: 'Welcome Back',
  fullName: 'Full Name',
  namePlaceholder: 'John Doe',
  email: 'Email',
  emailPlaceholder: 'john@example.com',
  password: 'Password',
  login: 'Login',
  signup: 'Signup',
  haveAccount: 'Already have account?',
  noAccount: "Don't have account?",
} as const;

export function getLoginStrings(): typeof en {
  return en;
}
