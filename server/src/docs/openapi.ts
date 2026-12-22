export const openApi = {
  openapi: '3.0.3',
  info: {
    title: 'FleaMarket NULP API',
    version: '1.0.0-draft',
    description: 'HTTP API for the Lviv Polytechnic student marketplace. Documentation in progress.',
  },
  servers: [{ url: '/api' }],
  paths: {
    '/health': {
      get: {
        operationId: 'getHealth',
        tags: ['Health'],
        summary: 'Check whether the API server is responding',
        description: 'This endpoint does not check PostgreSQL or Cloudinary connectivity.',
        responses: {
          '200': {
            description: 'The Express server is running.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['status', 'message'],
                  properties: {
                    status: { type: 'string', enum: ['ok'] },
                    message: { type: 'string', example: 'FleaMarket NULP Server is running!' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
