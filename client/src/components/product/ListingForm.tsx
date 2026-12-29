import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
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
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { getCategories, uploadProductImage, type CreateProductPayload, type ProductCategory } from '../../api/products';
import type { LocationId } from '../../types/filters';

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

type PhotoPreview = { id: string; file: File } | { id: string; url: string };

function PreviewImage({ file, alt }: { file: File; alt: string }) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!image.current) return;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <img ref={image} alt={alt} className="h-full w-full object-cover" />;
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

interface ListingFormProps {
  token: string;
  initial?: CreateProductPayload;
  onSave: (values: CreateProductPayload) => Promise<void>;
}

export default function ListingForm({ token, initial, onSave }: ListingFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedPhotoUrls = useRef(new Map<string, string>());
  const submitting = useRef(false);
  const validationSummaryRef = useRef<HTMLDivElement | null>(null);
  const submitErrorRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial?.categoryId ?? '');
  const [condition, setCondition] = useState(initial?.condition ?? null);
  const [categories, setCategories] = useState<ProductCategory[] | null>(null);
  const [categoryError, setCategoryError] = useState(false);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [location, setLocation] = useState(initial?.location ?? '');
  const [price, setPrice] = useState(initial?.price.toString() ?? '');
  const [isFree, setIsFree] = useState(initial?.price === 0);
  const [photos, setPhotos] = useState<PhotoPreview[]>(() =>
    initial?.images.map((url, index) => ({ id: `existing-${index}`, url })) ?? []);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCategories() {
      try {
        const data = await getCategories(controller.signal);
        if (!controller.signal.aborted) setCategories(data);
      } catch {
        if (!controller.signal.aborted) setCategoryError(true);
      }
    }
    void loadCategories();
    return () => controller.abort();
  }, [categoryAttempt]);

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
    if (submitting.current) return;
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
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setErrors((prev) => ({
          ...prev,
          photos: 'Дозволено завантажувати лише зображення (JPG, PNG, WebP)',
        }));
        continue;
      }

      if (file.size >= MAX_FILE_SIZE_MB * 1024 * 1024) {
        setErrors((prev) => ({
          ...prev,
          photos: `Розмір кожного фото має бути меншим за ${MAX_FILE_SIZE_MB} МіБ`,
        }));
        continue;
      }

      nextPhotos.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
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

  const movePhoto = (from: number, to: number) => {
    if (submitting.current || from === to || to < 0 || to >= photos.length) return;
    setPhotos(current => {
      const reordered = [...current];
      const [photo] = reordered.splice(from, 1);
      reordered.splice(to, 0, photo);
      return reordered;
    });
  };

  const handleRemovePhoto = (id: string) => {
    if (submitting.current) return;
    uploadedPhotoUrls.current.delete(id);
    setPhotos((prev) => prev.filter((item) => item.id !== id));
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
    if (submitting.current) return;
    setSubmitError(null);
    if (!validateForm()) return;
    submitting.current = true;
    setIsSubmitting(true);

    try {
      const images: string[] = [];
      for (const photo of photos) {
        if ('url' in photo) {
          images.push(photo.url);
          continue;
        }
        let url = uploadedPhotoUrls.current.get(photo.id);
        if (!url) {
          url = await uploadProductImage(photo.file, token);
          uploadedPhotoUrls.current.set(photo.id, url);
        }
        images.push(url);
      }

      await onSave({
        title: title.trim(),
        description: description.trim(),
        price: isFree ? 0 : Number(price),
        categoryId: category,
        condition,
        location,
        images,
      });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Не вдалося зберегти оголошення.');
      requestAnimationFrame(() => submitErrorRef.current?.focus());
    } finally {
      submitting.current = false;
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
          {initial ? 'Редагувати оголошення' : 'Створити нове оголошення'}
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

      {Object.values(errors).some(Boolean) && (
        <div ref={validationSummaryRef} tabIndex={-1} role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 focus-visible:outline-2 focus-visible:outline-red-500 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <p className="font-semibold">Перевірте поля форми:</p>
          <ul className="mt-2 list-inside list-disc space-y-1 break-words [overflow-wrap:anywhere]">
            {Object.values(errors).filter(Boolean).map((error) => <li key={error}>{error}</li>)}
          </ul>
        </div>
      )}
      <form onSubmit={handleSubmit} aria-busy={isSubmitting} noValidate className="min-w-0 space-y-6">
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
                Фотографії товару
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                Додайте до {MAX_PHOTOS} фотографій (JPG, PNG або WebP, кожна менша за {MAX_FILE_SIZE_MB} МіБ). Перше фото буде обкладинкою.
              </p>
            </div>
            <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-slate-800 dark:text-slate-300">
              {photos.length} / {MAX_PHOTOS}
            </span>
          </div>

          <fieldset disabled={isSubmitting} className="min-w-0">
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
                {'url' in photo ? (
                  <img src={photo.url} alt={`Фото ${index + 1}`} className="h-full w-full object-cover" />
                ) : (
                  <PreviewImage file={photo.file} alt={`Попередній перегляд ${index + 1}`} />
                )}
                <div className="absolute inset-x-1 bottom-1 flex items-center justify-between rounded-lg bg-slate-950/85 text-white">
                  <button type="button" aria-label={`Перемістити фото ${index + 1} раніше`}
                    disabled={index === 0} onClick={() => movePhoto(index, index - 1)}
                    className="grid size-9 shrink-0 place-items-center rounded-lg enabled:hover:bg-white/20 disabled:opacity-30">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </button>
                  {index === 0 ? (
                    <span className="text-xs font-semibold">Обкладинка</span>
                  ) : (
                    <button type="button" aria-label={`Зробити фото ${index + 1} обкладинкою`}
                      onClick={() => movePhoto(index, 0)}
                      className="min-h-9 flex-1 rounded-lg text-xs font-medium hover:bg-white/20">
                      На обкладинку
                    </button>
                  )}
                  <button type="button" aria-label={`Перемістити фото ${index + 1} пізніше`}
                    disabled={index === photos.length - 1} onClick={() => movePhoto(index, index + 1)}
                    className="grid size-9 shrink-0 place-items-center rounded-lg enabled:hover:bg-white/20 disabled:opacity-30">
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(photo.id)}
                  aria-label={`Видалити фото ${index + 1}`}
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

          </fieldset>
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

          <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
            Стан товару
            <select id="listing-condition" value={condition ?? ''}
              onChange={e => setCondition(e.target.value === 'NEW' ? 'NEW' : e.target.value === 'USED' ? 'USED' : null)}
              className="mt-1.5 block w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
              <option value="">Не вказано</option>
              <option value="NEW">Новий</option>
              <option value="USED">Вживаний</option>
            </select>
          </label>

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
                  setLocation(e.target.value);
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
                {initial?.location && !LOCATIONS.some(loc => loc.label === initial.location) && (
                  <option value={initial.location}>{initial.location}</option>
                )}
                {LOCATIONS.map((loc) => (
                  <option key={loc.value} value={loc.label}>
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
            to={initial ? '/profile' : '/'}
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
            {isSubmitting ? 'Збереження…' : initial ? 'Зберегти зміни' : 'Опублікувати оголошення'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
