function ref(name: string): { $ref: string } {
  return { $ref: '#/components/schemas/' + name };
}

function object(properties: Record<string, object>) {
  return { type: 'object', required: Object.keys(properties), properties };
}

const id = { type: 'string', format: 'uuid' };
const createdAt = { type: 'string', format: 'date-time' };
const email = { type: 'string', format: 'email', example: 'student@example.org' };
const password = { type: 'string', format: 'password', writeOnly: true };
const token = { type: 'string', description: 'Access JWT valid for 15 minutes.' };
const name = { type: 'string', example: 'Olena' };
const message = { type: 'string' };
const seller = {
  id, name,
  telegram: { type: 'string', nullable: true, example: '@example_student' },
  institute: { type: 'string', nullable: true, example: 'IKNI' },
};
const account = { ...seller, email, role: ref('Role'), avatarUrl: { type: 'string', format: 'uri', nullable: true } };
const moderation = {
  banReason: { type: 'string', nullable: true },
  id, name, email, role: ref('Role'),
  bannedAt: { ...createdAt, nullable: true },
};

const condition = { type: 'string', nullable: true, enum: ['NEW', 'USED', null], description: 'Null if unspecified.' };
const listingFields = {
  condition,
  title: { type: 'string', minLength: 4, maxLength: 80, example: 'USB-C adapter' },
  description: { type: 'string', minLength: 15, example: 'USB-C to HDMI adapter in good condition.' },
  categoryId: id,
  location: { type: 'string', minLength: 1, example: 'Гуртожиток №1' },
  price: {
    description: 'Amount in UAH from 0 to 1,000,000. Numeric strings are also accepted.',
    oneOf: [{ type: 'number', minimum: 0, maximum: 1000000 }, { type: 'string', example: '200' }],
  },
  images: {
    type: 'array', maxItems: 3,
    items: { type: 'string', format: 'uri', pattern: '^[Hh][Tt][Tt][Pp][Ss]?://' },
  },
};

export const schemas = {
  Health: object({
    status: { type: 'string', enum: ['ok'] },
    message: { ...message, example: 'FleaMarket NULP Server is running!' },
  }),
  Message: object({ message }),
  LoginRequest: object({ email, password: { ...password, minLength: 1 } }),
  RegisterRequest: {
    type: 'object',
    required: ['email', 'password', 'name'],
    properties: {
      email, password: { ...password, minLength: 8, description: 'Maximum 72 UTF-8 bytes.' }, name,
      telegram: seller.telegram, institute: seller.institute,
    },
  },
  LoginResponse: object({ message, token, user: ref('User') }),
  RegisterResponse: object({ message, token, user: ref('Profile') }),
  RefreshResponse: object({ token }),
  Role: { type: 'string', enum: ['USER', 'MODERATOR'] },
  User: object(account),
  Profile: object({ ...account, createdAt, showEmail: { type: 'boolean' }, showTelegram: { type: 'boolean' } }),
  SellerPage: object({
    profile: object({ id, name, createdAt, institute: seller.institute, avatarUrl: account.avatarUrl }),
    data: { type: 'array', items: ref('OwnProduct') }, pagination: ref('Pagination'),
  }),
  Seller: object({ id, name, institute: seller.institute }),
  SellerDetails: object({ ...seller, avatarUrl: account.avatarUrl, email: { ...email, nullable: true }, createdAt }),
  ModerationUser: object(moderation),
  ModerationListResponse: object({
    users: { type: 'array', items: ref('ModerationListItem') },
  }),
  SetUserBanRequest: {
    type: 'object', required: ['banned'], properties: {
      banned: { type: 'boolean' },
      reason: { type: 'string', maxLength: 500, description: 'Required when banning.' },
    },
  },
  SetUserBanResponse: object({ message, user: ref('ModerationUser') }),
  ModerationListItem: object({
    ...moderation, createdAt,
    _count: object({ products: { type: 'integer', minimum: 0 } }),
  }),
  Category: object({
    id,
    name: { type: 'string', example: 'Електроніка' },
    slug: { type: 'string', example: 'electronics' },
  }),
  ProductStatus: { type: 'string', enum: ['ACTIVE', 'SOLD'] },
  UpdateProductStatusRequest: object({ status: ref('ProductStatus') }),
  CreateProductRequest: {
    type: 'object',
    required: ['title', 'description', 'categoryId', 'location'],
    properties: {
      ...listingFields,
      price: { ...listingFields.price, default: 0 },
      images: { ...listingFields.images, default: [] },
    },
  },
  EditProductRequest: {
    type: 'object', minProperties: 1, additionalProperties: false,
    properties: listingFields,
  },
  Product: object({
    hiddenReason: { type: 'string', nullable: true },
    condition,
    id, createdAt, userId: id, categoryId: id,
    title: { type: 'string', example: 'USB-C adapter' },
    description: { type: 'string', example: 'USB-C to HDMI adapter in good condition.' },
    price: { type: 'number', description: 'Price in UAH. Zero means free.', example: 200 },
    images: { type: 'array', items: { type: 'string', format: 'uri' } },
    location: { type: 'string', example: 'Гуртожиток №1' },
    status: ref('ProductStatus'),
  }),
  OwnProduct: {
    allOf: [ref('Product'), object({ category: ref('Category') })],
  },
  CatalogProduct: {
    allOf: [ref('OwnProduct'), object({ user: ref('Seller') })],
  },
  ProductDetails: {
    allOf: [ref('OwnProduct'), object({ user: ref('SellerDetails') })],
  },
  Pagination: object({
    total: { type: 'integer', minimum: 0, example: 23 },
    page: { type: 'integer', minimum: 1, example: 1 },
    limit: { type: 'integer', minimum: 1, example: 12 },
    totalPages: { type: 'integer', minimum: 0, example: 2 },
  }),
  UploadedImage: object({
    url: { type: 'string', format: 'uri', example: 'https://example.org/adapter.jpg' },
    publicId: { type: 'string', example: 'fmn_40c0bc65-f80d-4a50-b678-b9207e06db35' },
  }),
};

export const schemaRef: (name: keyof typeof schemas) => { $ref: string } = ref;
