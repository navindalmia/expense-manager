/**
 * Express Request Type Extensions
 * 
 * Extends Express Request with custom user property for JWT authentication
 */

declare global {
  namespace Express {
    interface Request {
      language?: string;
      user?: {
        id: number;
        emailVerified?: boolean;
      };
    }
  }
}

export {};
