import type { PrismaClient } from '@prisma/client';
import { categoriesData } from './categories';

const sellerId = 'b6a6610b-163b-4597-9535-390412f38f24';
const sellerEmail = 'demo-seller@example.invalid';

export function assertDemoAllowed(environment: string | undefined, args: string[]) {
  if (environment?.trim().toLowerCase() === 'production') {
    throw new Error('Demo seeding is disabled in production.');
  }
  if (!args.includes('--confirm-demo')) {
    throw new Error('Check DATABASE_URL first, then run npm run seed:demo -- --confirm-demo');
  }
}

export function seedDemo(prisma: PrismaClient, passwordHash: string) {
  return prisma.$transaction(async (tx) => {
    const seller = await tx.user.upsert({
      where: { id: sellerId },
      update: {},
      create: {
        id: sellerId,
        email: sellerEmail,
        passwordHash,
        name: 'Остап Політехнік',
        telegram: '@ostap_lpnu',
        institute: 'ІКНІ',
      },
    });
    if (seller.email !== sellerEmail) throw new Error('Demo seller ID is already in use.');

    await tx.category.createMany({ data: categoriesData, skipDuplicates: true });
    const categories = await tx.category.findMany({
      where: { slug: { in: categoriesData.map(c => c.slug) } },
      select: { id: true, slug: true },
    });
    if (categories.length !== categoriesData.length) throw new Error('Conflicting category names.');

    // Keep fixture IDs stable across edits so reruns preserve existing listings.
    return tx.product.createMany({
      data: demoProducts(categories).map(item => ({ ...item, userId: seller.id })),
      skipDuplicates: true,
    });
  });
}

function demoProducts(categories: { id: string; slug: string }[]) {
  const catMap = {
    textbooks: categories.find((c) => c.slug === 'textbooks')!.id,
    dorm: categories.find((c) => c.slug === 'dorm')!.id,
    electronics: categories.find((c) => c.slug === 'electronics')!.id,
    clothing: categories.find((c) => c.slug === 'clothing')!.id,
    other: categories.find((c) => c.slug === 'other')!.id,
  };

  return [
    {
      id: '6b75544a-fdf7-4b0b-a453-bce215d15785',
      title: 'Методичка з вищої математики (1 курс, ІКНІ)',
      description: 'Дуже допомогла закрити сесію на 90+. Є готові розв’язки типових розрахункових робіт.',
      price: 60,
      images: ['https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80'],
      location: '5-й корпус (ІКНІ)',
      categoryId: catMap.textbooks,
    },
    {
      id: 'dbcd8b94-0cc3-4b75-81da-9d2dc3c27d76',
      title: 'Білий лабораторний халат (розмір M)',
      description: 'Чистий бавовняний халат для лаб з хімії та фізики. Вдягався лише кілька разів.',
      price: 150,
      images: ['https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?auto=format&fit=crop&w=800&q=80'],
      location: 'Головний корпус (ГУК)',
      categoryId: catMap.clothing,
    },
    {
      id: 'c71d372d-119b-44c1-86e9-eaf2c75b09dd',
      title: 'Електричний чайник Philips 1.5L',
      description: 'Надійний чайник для гуртожитку, працює без нарікань, нагріває за 2 хвилини.',
      price: 250,
      images: ['https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=800&q=80'],
      location: 'Гуртожиток №3 (Лазаренка)',
      categoryId: catMap.dorm,
    },
    {
      id: '39216786-e107-4d02-baa2-2a26d5947360',
      title: 'Креслярська дошка А3 + рейсшина',
      description: 'Ідеальний стан для нарисної геометрії та інженерної графіки. У комплекті чохол.',
      price: 320,
      images: ['https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=800&q=80'],
      location: '2-й корпус',
      categoryId: catMap.textbooks,
    },
    {
      id: '3846e14f-0810-4fc1-aefd-e0a76c8e4ea0',
      title: 'Інженерний калькулятор Casio fx-82ES PLUS',
      description: 'Оригінальний науковий калькулятор з матрицями та комплексними числами. Рятував на іспитах.',
      price: 280,
      images: ['https://images.unsplash.com/photo-1587145820266-a5951ee6f620?auto=format&fit=crop&w=800&q=80'],
      location: '1-й корпус (вул. Карпінського)',
      categoryId: catMap.electronics,
    },
    {
      id: 'c21f7255-7ae3-4fc7-bd33-6fcf726c9db8',
      title: 'Перехідник Type-C на HDMI + USB 3.0',
      description: 'Зручний хаб для підключення ноутбука до університетських проекторів на презентаціях.',
      price: 190,
      images: ['https://images.unsplash.com/photo-1541807084-5c52b6b3adef?auto=format&fit=crop&w=800&q=80'],
      location: '5-й корпус (ІКНІ)',
      categoryId: catMap.electronics,
    },
    {
      id: '5ce85021-b9e6-4f04-8d77-25124d661be6',
      title: 'Настільна LED лампа на прищіпці',
      description: 'Гнучка лампа для навчання в гуртожитку, живиться від USB або повербанка, 3 режими світла.',
      price: 120,
      images: ['https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80'],
      location: 'Гуртожиток №8 (Лазаренка)',
      categoryId: catMap.dorm,
    },
    {
      id: '1498a3f2-644a-49bd-a80a-e503ebec9a62',
      title: 'Підручник «Дискретна математика» (Нікольський)',
      description: 'Тверда обкладинка, класичний підручник для студентів комп’ютерних наук.',
      price: 90,
      images: ['https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80'],
      location: 'Науково-технічна бібліотека (НТБ)',
      categoryId: catMap.textbooks,
    },
    {
      id: '133d44c3-8bf2-4611-b229-2f682de1108b',
      title: 'Конспекти лекцій з архітектури комп’ютерів',
      description: 'Повний курс лекцій, оформлений у зошиті А4. Віддам тому, хто купить шоколадку :)',
      price: 0,
      images: ['https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=800&q=80'],
      location: '5-й корпус або ГУК',
      categoryId: catMap.other,
    },
    {
      id: 'fc157f36-eb72-41fb-999a-dcba580a421a',
      title: 'Сушарка для одягу розкладна',
      description: 'Міцна металева сушарка в кімнату гуртожитку. Займає мінімум місця в складеному стані.',
      price: 200,
      images: ['https://images.unsplash.com/photo-1582735689369-4fe89db7114c?auto=format&fit=crop&w=800&q=80'],
      location: 'Гуртожиток №10 (Лукаша)',
      categoryId: catMap.dorm,
    },
  ];
}
