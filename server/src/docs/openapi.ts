import { authPaths, securitySchemes } from './auth';
import { moderationPaths } from './moderation';
import { productPaths } from './products';
import { jsonResponse, responses } from './responses';
import { schemaRef, schemas } from './schemas';

export const openApi = {
  openapi: '3.0.3',
  info: {
    title: 'FleaMarket NULP API',
    version: '1.0.0',
    description: 'HTTP API for the Lviv Polytechnic student marketplace. Try it out sends real requests to this server. Use test accounts and disposable listings. JSON limit: 32 KiB (413). Browser writes require an allowed Origin (403). Rate-limited writes return 429.',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Sellers', description: 'Public seller profiles' },
    { name: 'Health', description: 'API availability' },
    { name: 'Auth', description: 'Accounts and sessions' },
    { name: 'Products', description: 'Public catalog and listing management' },
    { name: 'Favorites', description: 'Personal saved listings' },
    { name: 'Categories', description: 'Listing categories' },
    { name: 'Upload', description: 'Listing photos' },
    { name: 'Moderation', description: 'Account management for moderators' },
  ],
  components: { schemas, responses, securitySchemes },
  paths: {
    ...authPaths,
    ...productPaths,
    ...moderationPaths,
    '/health': {
      get: {
        operationId: 'getHealth',
        tags: ['Health'],
        summary: 'Check whether the API server is responding',
        description: 'This endpoint does not check PostgreSQL or Cloudinary connectivity.',
        responses: {
          '200': jsonResponse('The Express server is running.', schemaRef('Health')),
        },
      },
    },
  },
};
