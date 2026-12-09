import React, { useState, useEffect, useRef } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import {
  ImagePlus,
  X,
  Tag,
  MapPin,
  FileText,
  Banknote,
  Gift,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiBaseUrl, type ProductCategory } from '../api/products';
import type { LocationId } from '../types/filters';

type ListingLocation = Exclude<LocationId, 'all'>;

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

const LOCATIONS: readonly SelectOption<ListingLocation>[] = [
  { value: 'guk', label: 'Головний навчальний корпус (ГУК)' },
  { value: 'corpus-1', label: '1-й навчальний корпус' },
  { value: 'corpus-4', label: '4-й навчальний корпус' },
  { value: 'corpus-5', label: '5-й навчальний корпус' },
  { value: 'corpus-19', label: '19-й навчальний корпус' },
  { value: 'studmistechko', label: 'Студмістечко (загальне)' },
  { value: 'dorm-1', label: 'Гуртожиток №1' },
  { value: 'dorm-3', label: 'Гуртожиток №3' },
  { value: 'dorm-8', label: 'Гуртожиток №8' },
  { value: 'dorm-11', label: 'Гуртожиток №11' },
];

interface PhotoPreview {
  id: string;
  file: File;
  previewUrl: string;
}

interface FormErrors {
  title?: string;
  description?: string;
  category?: string;
  location?: string;
  price?: string;
  photos?: string;
}

const MAX_PHOTOS = 3;
const MAX_FILE_SIZE_MB = 5;

export default function CreateListingPage() {
  const { isAuthenticated, isLoading, token } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const validationSummaryRef = useRef<HTMLDivElement | null>(null);
  const submitErrorRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<ProductCategory[] | null>(null);
  const [categoryError, setCategoryError] = useState(false);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [location, setLocation] = useState<ListingLocation | ''>('');
  const [price, setPrice] = useState('');
  const [isFree, setIsFree] = useState(false);
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    async function loadCategories() {
      try {
        const response = await fetch(`${apiBaseUrl}/categories`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (!Array.isArray(data) || !data.every(item =>
          typeof item?.id === 'string' && typeof item.name === 'string'
        )) throw new Error();
        if (!controller.signal.aborted) setCategories(data);
      } catch {
        if (!controller.signal.aborted) setCategoryError(true);
      }
    }
    void loadCategories();
    return () => controller.abort();
  }, [isAuthenticated, categoryAttempt]);

  useEffect(() => {
    return () => {
      photos.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) {
    return <p role="status" className="px-4 py-16 text-center text-sm">Перевіряємо сесію…</p>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login?next=%2Fcreate" replace />;
  }

  const handleToggleFree = (checked: boolean) => {
    setIsFree(checked);
    if (checked) {
      setPrice('0');
      setErrors((prev) => ({ ...prev, price: undefined }));
    } else {
      setPrice('');
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (selectedFiles.length === 0) return;

    setErrors((prev) => ({ ...prev, photos: undefined }));

    const remainingSlots = MAX_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setErrors((prev) => ({
        ...prev,
        photos: `Можна завантажити максимум ${MAX_PHOTOS} фотографії`,
      }));
      e.target.value = '';
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    const nextPhotos: PhotoPreview[] = [];

    for (const file of filesToProcess) {
      if (!file.type.startsWith('image/')) {
        setErrors((prev) => ({
          ...prev,
          photos: 'Дозволено завантажувати лише зображення (JPG, PNG, WebP)',
        }));
        continue;
      }

      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        setErrors((prev) => ({
          ...prev,
          photos: `Розмір кожного фото не має перевищувати ${MAX_FILE_SIZE_MB} МБ`,
        }));
        continue;
      }

      nextPhotos.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (selectedFiles.length > remainingSlots) {
      setErrors((prev) => ({
        ...prev,
        photos: `Додано лише ${remainingSlots} фото (максимум ${MAX_PHOTOS} для оголошення)`,
      }));
    }

    setPhotos((prev) => [...prev, ...nextPhotos]);
    e.target.value = '';
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    setErrors((prev) => ({ ...prev, photos: undefined }));
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (!trimmedTitle) {
      nextErrors.title = 'Вкажіть назву оголошення';
    } else if (trimmedTitle.length < 4) {
      nextErrors.title = 'Назва має містити щонайменше 4 символи';
    } else if (trimmedTitle.length > 80) {
      nextErrors.title = 'Назва не може перевищувати 80 символів';
    }

    if (!category) {
      nextErrors.category = 'Оберіть категорію товару';
    }

    if (!location) {
      nextErrors.location = 'Оберіть корпус або гуртожиток НУ «ЛП»';
    }

    if (!trimmedDescription) {
      nextErrors.description = 'Додайте опис товару (стан, комплектація тощо)';
    } else if (trimmedDescription.length < 15) {
      nextErrors.description = 'Опис має містити щонайменше 15 символів';
    }

    if (!isFree) {
      const numericPrice = Number(price);
      if (price.trim() === '' || Number.isNaN(numericPrice)) {
        nextErrors.price = 'Вкажіть ціну або позначте «Віддам задарма»';
      } else if (numericPrice <= 0) {
        nextErrors.price = 'Ціна має бути більшою за 0 ₴ (або оберіть «Віддам задарма»)';
      } else if (numericPrice > 1000000) {
        nextErrors.price = 'Вказана занадто велика ціна';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => validationSummaryRef.current?.focus());
    }
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    if (!validateForm()) return;
    setIsSubmitting(true);

    try {
      if (!token) throw new Error('Сесія завершилася. Увійдіть знову.');
      if (!category) throw new Error('Вкажіть категорію.');

      const uploadedImages: string[] = [];
      for (const photo of photos) {
        const imageForm = new FormData();
        imageForm.append('image', photo.file);
        let uploadResponse: Response;
        try {
          uploadResponse = await fetch(`${apiBaseUrl}/upload`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: imageForm,
          });
        } catch {
          throw new Error('Не вдалося завантажити фото. Перевірте підключення до сервера.');
        }
        const uploadResult: unknown = await uploadResponse.json().catch(() => null);
        if (!uploadResponse.ok || !uploadResult || typeof uploadResult !== 'object' ||
            !('url' in uploadResult) || typeof uploadResult.url !== 'string') {
          throw new Error('Помилка завантаження фотографії. Оголошення не опубліковано.');
        }
        uploadedImages.push(uploadResult.url);
      }

      let response: Response;
      try {
        response = await fetch(`${apiBaseUrl}/products`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            price: isFree ? 0 : Number(price),
            categoryId: category,
            location: LOCATIONS.find((item) => item.value === location)?.label ?? location,
            images: uploadedImages,
          }),
        });
      } catch {
        throw new Error('Немає зв’язку з сервером. Оголошення не опубліковано.');
      }

      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result &&
          typeof result.message === 'string' ? result.message : 'Не вдалося опублікувати оголошення.';
        throw new Error(message);
      }
      const product = result && typeof result === 'object' && 'product' in result ? result.product : null;
      const productId = product && typeof product === 'object' && 'id' in product ? product.id : null;
      if (typeof productId !== 'string' && typeof productId !== 'number') {
        throw new Error('Сервер не повернув ID створеного оголошення.');
      }
      navigate(`/product/${encodeURIComponent(String(productId))}`, { replace: true });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Сталася помилка публікації.');
      requestAnimationFrame(() => submitErrorRef.current?.focus());
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6">
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад до каталогу
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-100 sm:text-3xl">
          Створити нове оголошення
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
          Заповніть інформацію про річ, щоб студенти Львівської Політехніки могли її знайти
        </p>
      </div>

      {submitError && (
        <div
          ref={submitErrorRef}
          tabIndex={-1}
          role="alert"
          className="mb-6 flex min-w-0 items-start gap-2.5 break-words [overflow-wrap:anywhere] rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <span>{submitError}</span>
        </div>
      )}

      {Object.keys(errors).length > 0 && (
        <div ref={validationSummaryRef} tabIndex={-1} role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 focus-visible:outline-2 focus-visible:outline-red-500 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <p className="font-semibold">Перевірте поля форми:</p>
          <ul className="mt-2 list-inside list-disc space-y-1 break-words [overflow-wrap:anywhere]">
            {Object.values(errors).filter(Boolean).map((error) => <li key={error}>{error}</li>)}
          </ul>
        </div>
      )}
      <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-6">
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
                Фотографії товару
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                Додайте до {MAX_PHOTOS} фотографій (JPG, PNG або WebP, до {MAX_FILE_SIZE_MB} МБ кожна). Перше фото буде обкладинкою.
              </p>
            </div>
            <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-slate-800 dark:text-slate-300">
              {photos.length} / {MAX_PHOTOS}
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handlePhotoSelect}
            className="hidden"
          />

          <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className="group relative aspect-4/3 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-slate-700 dark:bg-slate-800"
              >
                <img
                  src={photo.previewUrl}
                  alt={`Попередній перегляд ${index + 1}`}
                  className="h-full w-full object-cover"
                />
                {index === 0 && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-blue-600/90 px-2 py-0.5 text-[11px] font-medium text-white">
                    Головне фото
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(photo.id)}
                  aria-label="Видалити фото"
                  className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-gray-900/75 text-white transition-colors hover:bg-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}

            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-4/3 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-4 text-center text-gray-500 transition-colors hover:border-blue-500 hover:bg-blue-50/40 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-blue-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
              >
                <ImagePlus className="h-7 w-7" />
                <span className="text-xs font-medium">Додати фото</span>
              </button>
            )}
          </div>

          {errors.photos && (
            <p className="mt-2.5 text-xs text-red-600 dark:text-red-400">{errors.photos}</p>
          )}
        </section>

        <section className="min-w-0 space-y-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
            Основна інформація
          </h2>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="listing-title"
                className="text-sm font-medium text-gray-700 dark:text-slate-300"
              >
                Назва оголошення <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-gray-400 dark:text-slate-500">{title.length}/80</span>
            </div>
            <input
              id="listing-title"
              type="text"
              maxLength={80}
              placeholder="Наприклад: Конспекти з вищої математики або настільна лампа"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                errors.title
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
              }`}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="listing-category"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300"
              >
                <Tag className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                Категорія <span className="text-red-500">*</span>
              </label>
              <select
                id="listing-category"
                disabled={!categories?.length}
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  if (errors.category) {
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }
                }}
                className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 transition-all focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800 ${
                  errors.category
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                }`}
              >
                <option value="">{categoryError ? 'Категорії недоступні' : categories === null
                  ? 'Завантаження категорій…' : categories.length ? 'Оберіть категорію…' : 'Категорій поки немає'}</option>
                {categories?.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {categoryError && (
                <div role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
                  Не вдалося завантажити категорії.{' '}
                  <button type="button" className="underline" onClick={() => {
                    setCategoryError(false);
                    setCategoryAttempt(value => value + 1);
                  }}>Спробувати ще раз</button>
                </div>
              )}
              {errors.category && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.category}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="listing-location"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300"
              >
                <MapPin className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                Корпус або гуртожиток НУ «ЛП» <span className="text-red-500">*</span>
              </label>
              <select
                id="listing-location"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value as ListingLocation | '');
                  if (errors.location) {
                    setErrors((prev) => ({ ...prev, location: undefined }));
                  }
                }}
                className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 transition-all focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800 ${
                  errors.location
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                }`}
              >
                <option value="">Оберіть локацію зустрічі...</option>
                {LOCATIONS.map((loc) => (
                  <option key={loc.value} value={loc.value}>
                    {loc.label}
                  </option>
                ))}
              </select>
              {errors.location && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.location}</p>
              )}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="listing-description"
                className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300"
              >
                <FileText className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                Опис товару <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-gray-400 dark:text-slate-500">
                {description.length}/1000
              </span>
            </div>
            <textarea
              id="listing-description"
              rows={4}
              maxLength={1000}
              placeholder="Опишіть стан речі, характеристики, причину продажу або зручний час для зустрічі біля корпусу..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) {
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                errors.description
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
              }`}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.description}</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">Вартість</h2>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="listing-price"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300"
              >
                <Banknote className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                Ціна (грн) {!isFree && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <input
                  id="listing-price"
                  type="number"
                  min={0}
                  step={1}
                  disabled={isFree}
                  placeholder={isFree ? '0' : 'Наприклад, 250'}
                  value={isFree ? '0' : price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    if (errors.price) {
                      setErrors((prev) => ({ ...prev, price: undefined }));
                    }
                  }}
                  className={`w-full rounded-xl border pr-10 pl-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-500 ${
                    errors.price
                      ? 'border-red-400 bg-gray-50 focus:border-red-500 focus:ring-red-500/20 dark:bg-slate-800'
                      : 'border-gray-200 bg-gray-50 focus:border-blue-500 focus:bg-white focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-800'
                  }`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-medium text-gray-400 dark:text-slate-500">
                  ₴
                </span>
              </div>
              {errors.price && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.price}</p>
              )}
            </div>

            <div className="sm:pt-7">
              <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 select-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <input
                  type="checkbox"
                  checked={isFree}
                  onChange={(e) => handleToggleFree(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
                />
                <Gift className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Віддам задарма</span>
              </label>
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Скасувати
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || !categories?.length}
            className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 sm:w-auto sm:px-6"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isSubmitting ? 'Публікація...' : 'Опублікувати оголошення'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}