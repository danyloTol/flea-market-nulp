import { jsonResponse, responseRef } from './responses';
import { schemaRef } from './schemas';

const moderator = {
  tags: ['Moderation'],
  security: [{ bearerAuth: [] }],
};

const errors = {
  401: responseRef('Unauthorized'),
  403: responseRef('Forbidden'),
  500: responseRef('ServerError'),
  503: responseRef('SessionUnavailable'),
};

const targetErrors = {
  ...errors,
  400: responseRef('BadRequest'),
  404: responseRef('NotFound'),
};

const parameters = [{
  name: 'id', in: 'path', required: true,
  description: 'Target user ID. You cannot modify your own account or another moderator.',
  schema: { type: 'string', format: 'uuid' },
}];

export const moderationPaths = {
  '/moderation/users': {
    get: {
      ...moderator,
      operationId: 'getUsers',
      summary: 'List all accounts and their listing counts',
      description: 'Requires the MODERATOR role. Returns all accounts, newest first.',
      responses: {
        200: jsonResponse('Accounts and listing counts.', schemaRef('ModerationListResponse')),
        ...errors,
      },
    },
  },
  '/moderation/users/{id}/ban': {
    patch: {
      ...moderator,
      operationId: 'setUserBan',
      summary: 'Ban or unban a user',
      description: 'Requires the MODERATOR role. Banning hides the user’s listings from the public catalog. Unbanning clears bannedAt.',
      parameters,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaRef('SetUserBanRequest') } },
      },
      responses: {
        200: jsonResponse('Updated account.', schemaRef('SetUserBanResponse')),
        ...targetErrors,
      },
    },
  },
  '/moderation/users/{id}': {
    delete: {
      ...moderator,
      operationId: 'deleteUser',
      summary: 'Permanently delete a user and their listings',
      description: 'Requires the MODERATOR role. This also deletes the user’s sessions and cannot be undone.',
      parameters,
      responses: {
        200: jsonResponse('Account deleted.', schemaRef('Message')),
        ...targetErrors,
      },
    },
  },
};
