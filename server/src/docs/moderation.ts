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
  '/moderation/reports': {
    post: {
      ...moderator, operationId: 'reportProduct', summary: 'Report another user’s active listing',
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['productId', 'reason'], properties: {
          productId: { type: 'string' },
          reason: { type: 'string', enum: ['SPAM', 'FRAUD', 'PROHIBITED', 'MISLEADING', 'OTHER'] },
          details: { type: 'string', maxLength: 500, description: 'Required for OTHER.' },
        },
      } } } },
      responses: { ...targetErrors, 201: jsonResponse('Report submitted.', schemaRef('Message')),
        409: jsonResponse('Duplicate or concurrent update.', schemaRef('Message')) },
    },
    get: {
      ...moderator, operationId: 'listReports', summary: 'MODERATOR queue and audit history',
      parameters: [
        { in: 'query', name: 'view', schema: { type: 'string', enum: ['pending', 'hidden', 'history'], default: 'pending' } },
        { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
      ],
      responses: { ...errors, 400: responseRef('BadRequest'), 200: jsonResponse('Reports or audit events.', {
        type: 'object', properties: { data: { type: 'array', maxItems: 15, items: { type: 'object' } }, hasMore: { type: 'boolean' } },
      }) },
    },
  },
  '/moderation/reports/{id}': {
    patch: {
      ...moderator, operationId: 'resolveReport', summary: 'MODERATOR decision or restoration',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['action'], properties: {
          action: { type: 'string', enum: ['HIDE', 'DISMISS', 'RESTORE'] },
          reason: { type: 'string', maxLength: 500, description: 'Required for HIDE. Visible to the seller.' },
        },
      } } } },
      responses: { ...targetErrors, 204: { description: 'Decision recorded.' },
        409: jsonResponse('Report already handled or changed.', schemaRef('Message')) },
    },
  },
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
