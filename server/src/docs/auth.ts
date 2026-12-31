import { jsonResponse, responseRef } from './responses';
import { schemaRef } from './schemas';

export const securitySchemes = {
  bearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'Paste the token from login, registration or refresh without the Bearer prefix.',
  },
  refreshCookie: {
    type: 'apiKey',
    in: 'cookie',
    name: 'refreshToken',
    description: 'Browser-managed HttpOnly cookie. Sign in on this origin instead of entering a cookie manually.',
  },
};

const cookieHeaders = {
  'Set-Cookie': {
    description: 'Sets refreshToken for /api/auth with HttpOnly, SameSite=Lax and Secure in production.',
    schema: { type: 'string' },
  },
};

function credentials(schema: 'LoginRequest' | 'RegisterRequest') {
  return { required: true, content: { 'application/json': { schema: schemaRef(schema) } } };
}

const signInGuide = 'Use a test account. The browser stores the refresh cookie for up to 14 days. Copy the returned token into Authorize → bearerAuth to call protected endpoints.';

const avatarResponses = {
  200: jsonResponse('Current avatar URL or null after removal.', {
    type: 'object', required: ['avatarUrl'],
    properties: { avatarUrl: { type: 'string', format: 'uri', nullable: true } },
  }),
  401: responseRef('Unauthorized'),
  403: responseRef('Forbidden'),
  404: responseRef('NotFound'),
  409: jsonResponse('Profile changed. Reload before retrying.', schemaRef('Message')),
  500: responseRef('ServerError'),
  503: responseRef('SessionUnavailable'),
};

export const authPaths = {
  '/auth/forgot-password': {
    post: {
      tags: ['Auth'], operationId: 'forgotPassword', summary: 'Request a password reset email',
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } },
      } } } },
      responses: {
        202: jsonResponse('Generic acceptance, including unknown or throttled addresses.', schemaRef('Message')),
        400: jsonResponse('Invalid email.', schemaRef('Message')),
        503: jsonResponse('Email not configured.', schemaRef('Message')),
      },
    },
  },
  '/auth/reset-password': {
    post: {
      tags: ['Auth'], operationId: 'resetPassword', summary: 'Consume a single-use token and revoke sessions',
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['token', 'newPassword'], properties: {
          token: { type: 'string', pattern: '^[0-9a-f]{64}$', writeOnly: true },
          newPassword: { type: 'string', format: 'password', minLength: 8, writeOnly: true },
        },
      } } } },
      responses: {
        204: { description: 'Password changed. Sign in again.' },
        400: jsonResponse('Invalid or expired token, weak or unchanged password.', schemaRef('Message')),
        429: jsonResponse('Too many attempts.', schemaRef('Message')),
        503: jsonResponse('Service unavailable.', schemaRef('Message')),
      },
    },
  },
  '/users/{id}': {
    get: {
      tags: ['Sellers'], operationId: 'getSeller', summary: 'Public seller and active listings',
      parameters: [
        { in: 'query', name: 'sort', description: 'Newest first or sort by price.', schema: { type: 'string', enum: ['newest', 'asc', 'desc'], default: 'newest' } },
        { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, maximum: 1000000, default: 1 } },
      ],
      responses: {
        200: jsonResponse('Up to 12 active listings. Contacts are available on listing details only.', schemaRef('SellerPage')),
        400: responseRef('BadRequest'), 404: responseRef('NotFound'), 500: responseRef('ServerError'),
      },
    },
  },
  '/users/me/password': {
    patch: {
      tags: ['Auth'], operationId: 'changePassword', security: [{ bearerAuth: [] }],
      summary: 'Change password and revoke all sessions including this one',
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['currentPassword', 'newPassword'], additionalProperties: false,
        properties: {
          currentPassword: { type: 'string', format: 'password' },
          newPassword: { type: 'string', format: 'password', minLength: 8, description: 'Maximum 72 UTF-8 bytes.' },
        },
      } } } },
      responses: {
        429: jsonResponse('Rate limit reached. See Retry-After.', schemaRef('Message')),
        204: { description: 'Password changed. Sign in again.' },
        400: responseRef('BadRequest'), 401: responseRef('Unauthorized'),
        403: jsonResponse('Incorrect password or blocked account.', schemaRef('Message')),
        500: responseRef('ServerError'), 503: responseRef('SessionUnavailable'),
      },
    },
  },
  '/users/me/avatar': {
    put: {
      tags: ['Auth'], operationId: 'replaceAvatar', security: [{ bearerAuth: [] }],
      summary: 'Set a 512 × 512 avatar from a JPEG, PNG or WebP under 5 MiB',
      requestBody: {
        required: true,
        content: { 'multipart/form-data': { schema: {
          type: 'object', required: ['image'], properties: { image: { type: 'string', format: 'binary' } },
        } } },
      },
      responses: {
        ...avatarResponses,
        400: responseRef('BadRequest'),
        413: jsonResponse('File too large.', schemaRef('Message')),
        415: jsonResponse('Unsupported image.', schemaRef('Message')),
        502: jsonResponse('Avatar upload failed.', schemaRef('Message')),
      },
    },
    delete: {
      tags: ['Auth'], operationId: 'removeAvatar', security: [{ bearerAuth: [] }],
      summary: 'Remove your avatar', responses: avatarResponses,
    },
  },
  '/auth/register': {
    post: {
      tags: ['Auth'],
      operationId: 'register',
      summary: 'Create an account and start a session',
      description: signInGuide,
      requestBody: credentials('RegisterRequest'),
      responses: {
        429: jsonResponse('Rate limit reached. See Retry-After.', schemaRef('Message')),
        201: {
          ...jsonResponse('Account created.', schemaRef('RegisterResponse')),
          headers: cookieHeaders,
        },
        400: responseRef('BadRequest'),
        409: jsonResponse('Email already registered.', schemaRef('Message')),
        500: responseRef('ServerError'),
      },
    },
  },
  '/auth/login': {
    post: {
      tags: ['Auth'],
      operationId: 'login',
      summary: 'Sign in with email and password',
      description: signInGuide,
      requestBody: credentials('LoginRequest'),
      responses: {
        429: jsonResponse('Rate limit reached. See Retry-After.', schemaRef('Message')),
        200: {
          ...jsonResponse('Session created.', schemaRef('LoginResponse')),
          headers: cookieHeaders,
        },
        400: responseRef('BadRequest'),
        401: jsonResponse('Incorrect email or password.', schemaRef('Message')),
        403: responseRef('Forbidden'),
        500: responseRef('ServerError'),
      },
    },
  },
  '/users/me': {
    delete: {
      tags: ['Auth'], operationId: 'deleteAccount', security: [{ bearerAuth: [] }],
      summary: 'Permanently delete your account, listings, favorites and sessions',
      description: 'Listing image files remain in cloud storage. Avatar cleanup is best effort.',
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['currentPassword'], additionalProperties: false,
        properties: { currentPassword: { type: 'string', format: 'password' } },
      } } } },
      responses: {
        204: { description: 'Account deleted.' },
        400: responseRef('BadRequest'), 401: responseRef('Unauthorized'),
        403: jsonResponse('Incorrect password or blocked account.', schemaRef('Message')),
        500: responseRef('ServerError'), 503: responseRef('SessionUnavailable'),
      },
    },
    patch: {
      tags: ['Auth'],
      operationId: 'updateProfile',
      summary: 'Edit your own profile',
      description: 'Only supplied fields change. Values are trimmed. Null or blank clears Telegram or institute.',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object', minProperties: 1, additionalProperties: false,
              properties: {
                name: { type: 'string', minLength: 1, maxLength: 80, example: 'Данило' },
                institute: { type: 'string', nullable: true, maxLength: 120 },
                showEmail: { type: 'boolean', description: 'Expose email on listing details.' },
                showTelegram: { type: 'boolean', description: 'Expose Telegram on listing details.' },
                telegram: {
                  type: 'string', nullable: true, example: '@student_nulp',
                  description: 'Username (5–32 characters), @username or public t.me / telegram.me URL. Stored as @username.',
                },
              },
            },
          },
        },
      },
      responses: {
        200: jsonResponse('Updated profile.', schemaRef('Profile')),
        400: responseRef('BadRequest'),
        401: responseRef('Unauthorized'),
        403: responseRef('Forbidden'),
        404: responseRef('NotFound'),
        500: responseRef('ServerError'),
        503: responseRef('SessionUnavailable'),
      },
    },
  },
  '/auth/me': {
    get: {
      tags: ['Auth'],
      operationId: 'getCurrentUser',
      summary: 'Get the current profile and role',
      security: [{ bearerAuth: [] }],
      responses: {
        200: jsonResponse('Current user profile.', schemaRef('Profile')),
        401: responseRef('Unauthorized'),
        403: responseRef('Forbidden'),
        404: responseRef('NotFound'),
        500: responseRef('ServerError'),
        503: responseRef('SessionUnavailable'),
      },
    },
  },
  '/auth/refresh': {
    post: {
      tags: ['Auth'],
      operationId: 'refreshSession',
      summary: 'Rotate the refresh cookie and issue a new access JWT',
      description: 'The original session deadline stays fixed. Replace the bearer token in Authorize manually after refreshing.',
      security: [{ refreshCookie: [] }],
      responses: {
        200: {
          ...jsonResponse('Access token renewed.', schemaRef('RefreshResponse')),
          headers: cookieHeaders,
        },
        401: responseRef('Unauthorized'),
        500: responseRef('ServerError'),
      },
    },
  },
  '/auth/logout': {
    post: {
      tags: ['Auth'],
      operationId: 'logout',
      summary: 'Revoke the session identified by the cookie',
      description: 'Also succeeds without a cookie. Clear the bearer token in Authorize separately. Other sessions remain active.',
      security: [{ refreshCookie: [] }, {}],
      responses: {
        204: {
          description: 'Signed out. No response body.',
          headers: {
            'Set-Cookie': {
              description: 'Expires refreshToken on /api/auth.',
              schema: { type: 'string' },
            },
          },
        },
        503: responseRef('SessionUnavailable'),
      },
    },
  },
};
