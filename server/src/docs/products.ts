import { jsonResponse, responseRef } from './responses';
import { schemaRef } from './schemas';

const security = [{ bearerAuth: [] }];
const serverError = { 500: responseRef('ServerError') };
const protectedErrors = {
  ...serverError,
  401: responseRef('Unauthorized'),
  403: responseRef('Forbidden'),
  503: responseRef('SessionUnavailable'),
};
const itemErrors = { 400: responseRef('BadRequest'), 404: responseRef('NotFound') };
const uuid = { type: 'string', format: 'uuid' };
const productId = [{ name: 'id', in: 'path', required: true, schema: uuid }];
const pagination = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 12 } },
];

function list(items: object, paginated = false) {
  return {
    type: 'object',
    required: paginated ? ['data', 'pagination'] : ['data'],
    properties: {
      data: { type: 'array', items },
      ...(paginated ? { pagination: schemaRef('Pagination') } : {}),
    },
  };
}

function productResult(product: object) {
  return {
    type: 'object', required: ['message', 'product'],
    properties: { message: { type: 'string' }, product },
  };
}

const favoriteId = [{ name: 'productId', in: 'path', required: true, schema: uuid }];

export const productPaths = {
  '/favorites': {
    get: {
      tags: ['Favorites'], operationId: 'getFavorites', security, parameters: pagination,
      summary: 'List my saved listings, most recently saved first',
      description: 'Sold listings remain visible. Listings from banned sellers are hidden.',
      responses: {
        200: jsonResponse('My favorites.', list(schemaRef('CatalogProduct'), true)),
        ...protectedErrors,
      },
    },
  },
  '/favorites/{productId}': {
    post: {
      tags: ['Favorites'], operationId: 'addFavorite', security, parameters: favoriteId,
      summary: 'Save an active listing',
      responses: {
        204: { description: 'Saved or already in favorites.' },
        400: responseRef('BadRequest'),
        404: jsonResponse('Listing missing, sold or hidden.', schemaRef('Message')),
        ...protectedErrors,
      },
    },
    delete: {
      tags: ['Favorites'], operationId: 'removeFavorite', security, parameters: favoriteId,
      summary: 'Remove a listing from my favorites',
      responses: {
        204: { description: 'Removed or already absent.' },
        400: responseRef('BadRequest'),
        ...protectedErrors,
      },
    },
  },
  '/categories': {
    get: {
      tags: ['Categories'], operationId: 'getCategories',
      summary: 'List categories in ascending name order',
      parameters: [{ in: 'query', name: 'catalog', description: 'Include meeting places and legacy filter values.', schema: { type: 'integer', enum: [1] } }],
      responses: {
        200: jsonResponse('Available categories.', {
          type: 'object', required: ['data'], properties: {
            data: { type: 'array', items: schemaRef('Category') },
            locations: { type: 'array', items: { type: 'object', properties: {
              name: { type: 'string' }, kind: { type: 'string' }, position: { type: 'integer' },
            } } },
            legacy: { type: 'array', items: { type: 'string' } },
          },
        }),
        ...serverError,
      },
    },
  },
  '/products': {
    get: {
      tags: ['Products'], operationId: 'getProducts',
      summary: 'Search active listings from sellers who are not banned',
      parameters: [
        ...pagination,
        { name: 'search', in: 'query', description: 'Case-insensitive match in title or description.', schema: { type: 'string' } },
        { name: 'condition', in: 'query', schema: { type: 'string', enum: ['NEW', 'USED'] } },
        { name: 'categoryId', in: 'query', schema: uuid },
        { name: 'location', in: 'query', description: 'Exact meeting place name.', schema: { type: 'string' } },
        { name: 'minPrice', in: 'query', description: 'Inclusive lower bound in UAH.', schema: { type: 'number' } },
        { name: 'maxPrice', in: 'query', description: 'Inclusive upper bound in UAH. Set to 0 for free items.', schema: { type: 'number' } },
        { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['createdAt', 'price'], default: 'createdAt' } },
        { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
      ],
      responses: {
        200: jsonResponse('Matching listings.', list(schemaRef('CatalogProduct'), true)),
        ...serverError,
      },
    },
    post: {
      tags: ['Products'], operationId: 'createProduct', security,
      summary: 'Create an active listing',
      description: 'Use a location name and category ID from GET /categories?catalog=1 and your unused photo URLs from POST /upload (valid for 24 hours). Text length checks apply after trimming.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaRef('CreateProductRequest') } },
      },
      responses: {
        201: jsonResponse('Listing created.', productResult(schemaRef('CatalogProduct'))),
        400: responseRef('BadRequest'),
        ...protectedErrors,
      },
    },
  },
  '/products/mine': {
    get: {
      tags: ['Products'], operationId: 'getMyProducts', security,
      summary: 'List my active and sold listings, newest first',
      parameters: pagination,
      responses: {
        200: jsonResponse('My listings.', list(schemaRef('OwnProduct'), true)),
        ...protectedErrors,
      },
    },
  },
  '/products/{id}': {
    patch: {
      tags: ['Products'], operationId: 'editProduct', security, parameters: productId,
      summary: 'Edit a listing I own',
      description: 'Send only changed fields. Images replace the entire ordered photo list. Keep existing URLs or use your own fresh uploads. Send [] to clear photos. Ownership and status cannot be changed here.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaRef('EditProductRequest') } },
      },
      responses: {
        200: jsonResponse('Updated listing.', productResult(schemaRef('CatalogProduct'))),
        ...itemErrors, ...protectedErrors,
      },
    },
    get: {
      tags: ['Products'], operationId: 'getProductById', parameters: productId,
      summary: 'Get listing details and seller contact information',
      description: 'Sold items remain accessible. Listings from banned sellers return 404.',
      responses: {
        200: jsonResponse('Listing details.', schemaRef('ProductDetails')),
        ...itemErrors, ...serverError,
      },
    },
    delete: {
      tags: ['Products'], operationId: 'deleteProduct', security, parameters: productId,
      summary: 'Delete a listing I own',
      responses: {
        200: jsonResponse('Listing deleted.', schemaRef('Message')),
        ...itemErrors, ...protectedErrors,
      },
    },
  },
  '/products/{id}/status': {
    patch: {
      tags: ['Products'], operationId: 'updateProductStatus', security, parameters: productId,
      summary: 'Mark my listing as sold or active',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaRef('UpdateProductStatusRequest') } },
      },
      responses: {
        200: jsonResponse('Status updated.', productResult(schemaRef('Product'))),
        ...itemErrors, ...protectedErrors,
      },
    },
  },
  '/upload': {
    post: {
      tags: ['Upload'], operationId: 'uploadImage', security,
      summary: 'Upload one listing photo',
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object', required: ['image'],
              properties: {
                image: { type: 'string', format: 'binary', description: 'JPEG, PNG or WebP under 5 MiB.' },
              },
            },
          },
        },
      },
      responses: {
        200: jsonResponse('Use the returned URL in the listing images array.', schemaRef('UploadedImage')),
        502: jsonResponse('Upload failed.', schemaRef('Message')),
        400: jsonResponse('Missing image.', schemaRef('Message')),
        413: jsonResponse('Image is 5 MiB or larger.', schemaRef('Message')),
        415: jsonResponse('Unsupported image type or mismatched file signature.', schemaRef('Message')),
        ...protectedErrors,
      },
    },
  },
};
