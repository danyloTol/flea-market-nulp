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
import { useAuth, AUTH_TOKEN_KEY } from '../context/AuthContext';
import { getCatalogOptions } from '../api/products';
import type { FilterOption } from '../types/filters';

const LOCATIONS: readonly string[] = [
  'Головний навчальний корпус (ГУК)',
  '1-й навчальний корпус',
  '4-й навчальний корпус',
  '5-й навчальний корпус',
  '19-й навчальний корпус',
  'Студмістечко (загальне)',
  'Гуртожиток №1',
  'Гуртожиток №3',
  'Гуртожиток №8',
  'Гуртожиток №11',
];

interface PhotoPreview {
  id: string;
  file: File;
  previewUrl: string;
  uploadedUrl?: string;
}

interface FormErrors {
  title?: string;
  description?: string;
  category?: string;
  location?: string;
  price?: string;
  photos?: string;
}

interface UploadResponse {
  url?: string;
  message?: string;
}

interface CreateProductResponse {
  product?: {
    id?: string | number;
  };
  id?: string | number;
  message?: string;
}

const MAX_PHOTOS = 3;
const MAX_FILE_SIZE_MB = 5;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export default function CreateListingPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categories, setCategories] = useState<FilterOption[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [location, setLocation] = useState('');
  const [price, setPrice] = useState('');
  const [isFree, setIsFree] = useState(false);
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStep, setSubmitStep] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        setIsLoadingCategories(true);
        setCategoriesError(null);
        const options = await getCatalogOptions(controller.signal);
        const validCategories = options.categories.filter((c) => c.id !== 'all');
        setCategories(validCategories);
        if (validCategories.length === 0) {
          setCategoriesError('Категорії ще не додані в базу даних');
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setCategoriesError('Не вдалося завантажити список категорій');
      } finally {
        setIsLoadingCategories(false);
      }
    }

    void loadCategories();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      photos.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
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

    if (!categoryId) {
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
    return Object.keys(nextErrors).length === 0;
  };

  const uploadSinglePhoto = async (file: File, token: string): Promise<string> => {
    const formData = new FormData();
    formData.append('image', file);

    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data: UploadResponse = await response.json().catch(() => ({}));

    if (!response.ok || !data.url) {
      throw new Error(
        data.message || `Не вдалося завантажити фото «${file.name}»`,
      );
    }

    return data.url;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateForm()) return;

    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
      setSubmitError('Сесія завершилася. Будь ласка, увійдіть в акаунт знову.');
      return;
    }

    setIsSubmitting(true);

    try {
      const uploadedUrls: string[] = [];

      for (let i = 0; i < photos.length; i += 1) {
        const currentPhoto = photos[i];

        if (currentPhoto.uploadedUrl) {
          uploadedUrls.push(currentPhoto.uploadedUrl);
          continue;
        }

        setSubmitStep(`Завантаження фото ${i + 1} із ${photos.length}...`);
        const url = await uploadSinglePhoto(currentPhoto.file, token);
        uploadedUrls.push(url);

        setPhotos((prev) =>
          prev.map((item) =>
            item.id === currentPhoto.id ? { ...item, uploadedUrl: url } : item,
          ),
        );
      }

      setSubmitStep('Збереження оголошення...');

      const payload = {
        title: title.trim(),
        description: description.trim(),
        price: isFree ? 0 : Number(price),
        location,
        categoryId,
        images: uploadedUrls,
      };

      const response = await fetch(`${API_BASE_URL}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data: CreateProductResponse = await response.json().catch(() => ({}));

      if (response.status !== 201 && !response.ok) {
        throw new Error(
          data.message || 'Не вдалося опублікувати оголошення. Спробуйте ще раз.',
        );
      }

      const rawId = data.product?.id ?? data.id;
      if (rawId === undefined || rawId === null || String(rawId).trim() === '') {
        throw new Error('Сервер не повернув ідентифікатор створеного оголошення.');
      }

      navigate(`/product/${String(rawId)}`, { replace: true });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Сталася помилка під час публікації оголошення. Спробуйте ще раз.',
      );
    } finally {
      setIsSubmitting(false);
      setSubmitStep(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад до каталогу
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Створити нове оголошення
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Заповніть інформацію про річ, щоб студенти Львівської Політехніки могли її знайти
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-medium">Помилка публікації</p>
            <p className="mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                Фотографії товару
              </h2>
              <p className="mt-0.5 text-xs text-gray-500">
                Додайте до {MAX_PHOTOS} фотографій (JPG, PNG або WebP, до {MAX_FILE_SIZE_MB} МБ кожна). Перше фото буде обкладинкою.
              </p>
            </div>
            <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
              {photos.length} / {MAX_PHOTOS}
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handlePhotoSelect}
            disabled={isSubmitting}
            className="hidden"
          />

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className="group relative aspect-4/3 overflow-hidden rounded-xl border border-gray-200 bg-gray-100"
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
                  disabled={isSubmitting}
                  onClick={() => handleRemovePhoto(photo.id)}
                  aria-label="Видалити фото"
                  className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-gray-900/75 text-white transition-colors hover:bg-red-600 disabled:pointer-events-none disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}

            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-4/3 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-4 text-center text-gray-500 transition-colors hover:border-blue-500 hover:bg-blue-50/40 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-50"
              >
                <ImagePlus className="h-7 w-7" />
                <span className="text-xs font-medium">Додати фото</span>
              </button>
            )}
          </div>

          {errors.photos && (
            <p className="mt-2.5 text-xs text-red-600">{errors.photos}</p>
          )}
        </section>

        <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-gray-900">
            Основна інформація
          </h2>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="listing-title"
                className="text-sm font-medium text-gray-700"
              >
                Назва оголошення <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-gray-400">{title.length}/80</span>
            </div>
            <input
              id="listing-title"
              type="text"
              maxLength={80}
              disabled={isSubmitting}
              placeholder="Наприклад: Конспекти з вищої математики або настільна лампа"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                errors.title
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-600">{errors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="listing-category"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"
              >
                <Tag className="h-4 w-4 text-gray-400" />
                Категорія <span className="text-red-500">*</span>
              </label>
              <select
                id="listing-category"
                value={categoryId}
                disabled={isSubmitting || isLoadingCategories}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  if (errors.category) {
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }
                }}
                className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  errors.category
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              >
                <option value="">
                  {isLoadingCategories ? 'Завантаження категорій...' : 'Оберіть категорію...'}
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="mt-1 text-xs text-red-600">{errors.category}</p>
              )}
              {categoriesError && !errors.category && (
                <p className="mt-1 text-xs text-amber-600">{categoriesError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="listing-location"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"
              >
                <MapPin className="h-4 w-4 text-gray-400" />
                Корпус або гуртожиток НУ «ЛП» <span className="text-red-500">*</span>
              </label>
              <select
                id="listing-location"
                value={location}
                disabled={isSubmitting}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (errors.location) {
                    setErrors((prev) => ({ ...prev, location: undefined }));
                  }
                }}
                className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  errors.location
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              >
                <option value="">Оберіть локацію зустрічі...</option>
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              {errors.location && (
                <p className="mt-1 text-xs text-red-600">{errors.location}</p>
              )}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="listing-description"
                className="flex items-center gap-1.5 text-sm font-medium text-gray-700"
              >
                <FileText className="h-4 w-4 text-gray-400" />
                Опис товару <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-gray-400">
                {description.length}/1000
              </span>
            </div>
            <textarea
              id="listing-description"
              rows={4}
              maxLength={1000}
              disabled={isSubmitting}
              placeholder="Опишіть стан речі, характеристики, причину продажу або зручний час для зустрічі біля корпусу..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) {
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              className={`w-full rounded-xl border bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                errors.description
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600">{errors.description}</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-gray-900">Вартість</h2>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex-1">
              <label
                htmlFor="listing-price"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"
              >
                <Banknote className="h-4 w-4 text-gray-400" />
                Ціна (грн) {!isFree && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <input
                  id="listing-price"
                  type="number"
                  min={0}
                  step={1}
                  disabled={isFree || isSubmitting}
                  placeholder={isFree ? '0' : 'Наприклад, 250'}
                  value={isFree ? '0' : price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    if (errors.price) {
                      setErrors((prev) => ({ ...prev, price: undefined }));
                    }
                  }}
                  className={`w-full rounded-xl border pr-10 pl-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 ${
                    errors.price
                      ? 'border-red-400 bg-gray-50 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-gray-200 bg-gray-50 focus:border-blue-500 focus:bg-white focus:ring-blue-500/20'
                  }`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-medium text-gray-400">
                  ₴
                </span>
              </div>
              {errors.price && (
                <p className="mt-1 text-xs text-red-600">{errors.price}</p>
              )}
            </div>

            <div className="sm:pt-7">
              <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 select-none">
                <input
                  type="checkbox"
                  checked={isFree}
                  disabled={isSubmitting}
                  onChange={(e) => handleToggleFree(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                <Gift className="h-4 w-4 text-emerald-600" />
                <span>Віддам задарма</span>
              </label>
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            Скасувати
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {submitStep ?? (isSubmitting ? 'Публікація...' : 'Опублікувати оголошення')}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}