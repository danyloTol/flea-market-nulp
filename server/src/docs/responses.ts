import { schemaRef } from './schemas';

export function jsonResponse(description: string, schema: object) {
  return { description, content: { 'application/json': { schema } } };
}

const message = schemaRef('Message');

export function responseRef(name: keyof typeof responses) {
  return { $ref: '#/components/responses/' + name };
}

export const responses = {
  BadRequest: jsonResponse('Invalid request parameters or body.', message),
  Unauthorized: jsonResponse('Authentication is missing, invalid or expired.', message),
  Forbidden: jsonResponse('The account is blocked or lacks permission.', message),
  NotFound: jsonResponse('The requested resource was not found.', message),
  ServerError: jsonResponse('The server could not complete the request.', message),
  SessionUnavailable: jsonResponse('The session could not be checked or revoked.', message),
};
