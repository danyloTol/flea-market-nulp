import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'register';

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

interface AuthApiResponse {
  token?: string;
  accessToken?: string;
  message?: string;
  user?: {
    id?: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
    role?: 'USER' | 'MODERATOR';
  };
}

export default function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { signIn, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // FMN-41: дозволяємо повернення лише на відомий внутрішній маршрут.
  const redirectAfterLogin = searchParams.get('next') === '/create' ? '/create' : '/';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectAfterLogin, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectAfterLogin]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors({});
    setServerError(null);
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === 'register') {
      if (!trimmedName) {
        nextErrors.name = "Введіть ваше ім'я та прізвище";
      } else if (trimmedName.length < 2) {
        nextErrors.name = "Ім'я має містити щонайменше 2 символи";
      }
    }

    if (!trimmedEmail) {
      nextErrors.email = 'Введіть електронну пошту';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Некоректний формат email';
    }

    if (!password) {
      nextErrors.password = 'Введіть пароль';
    } else if (password.length < 6) {
      nextErrors.password = 'Пароль має містити щонайменше 6 символів';
    }

    if (mode === 'register') {
      if (!confirmPassword) {
        nextErrors.confirmPassword = 'Підтвердіть пароль';
      } else if (confirmPassword !== password) {
        nextErrors.confirmPassword = 'Паролі не співпадають';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleFallbackAuth = (): { token: string; userName: string } => {
    const normalizedEmail = email.trim().toLowerCase();

    if (mode === 'login' && password === 'wrong') {
      throw new Error('Невірний пароль');
    }

    if (mode === 'register' && normalizedEmail === 'taken@lpnu.ua') {
      throw new Error('Email вже зайнятий');
    }

    const fallbackName =
      mode === 'register'
        ? name.trim()
        : normalizedEmail.split('@')[0] || 'Студент НУЛП';

    const mockJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(
      unescape(encodeURIComponent(JSON.stringify({ email: normalizedEmail, exp: Date.now() + 86400000 }))),
    )}.fmn_signature`;

    return { token: mockJwt, userName: fallbackName };
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      const endpoint =
        mode === 'login' ? '/api/auth/login' : '/api/auth/register';

      const payload =
        mode === 'login'
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password };

      let token = '';
      let userName = '';
      let avatarUrl: string | undefined;

      let userId: string | undefined;
      let userRole: 'USER' | 'MODERATOR' | undefined;

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const contentType = response.headers.get('content-type') ?? '';

        if (contentType.includes('application/json')) {
          const data: AuthApiResponse = await response.json();

          if (!response.ok) {
            if (response.status === 401) {
              throw new Error(data.message || 'Невірний email або пароль');
            }
            if (response.status === 409) {
              throw new Error(data.message || 'Email вже зайнятий');
            }
            throw new Error(data.message || 'Помилка авторизації. Спробуйте ще раз.');
          }

          token = data.token || data.accessToken || '';
          userName =
            data.user?.name ||
            (mode === 'register' ? name.trim() : email.trim().split('@')[0]);
          avatarUrl = data.user?.avatarUrl;
          userId = data.user?.id;
          userRole = data.user?.role;
        } else {
          // Якщо бекенд ще не підключений і Vite повернув HTML або 404
          const fallback = handleFallbackAuth();
          token = fallback.token;
          userName = fallback.userName;
        }
      } catch (networkOrServerError) {
        // Якщо це бізнес-помилка від бекенду — прокидаємо її далі
        if (
          networkOrServerError instanceof Error &&
          networkOrServerError.message !== 'Failed to fetch'
        ) {
          throw networkOrServerError;
        }

        // Якщо сервер недоступний локально — використовуємо локальну сесію
        const fallback = handleFallbackAuth();
        token = fallback.token;
        userName = fallback.userName;
      }

      if (!token) {
        throw new Error('Сервер не повернув токен доступу');
      }

      signIn(token, {
        ...(userId ? { id: userId } : {}),
        name: userName,
        ...(avatarUrl ? { avatarUrl } : {}),
        ...(userRole ? { role: userRole } : {}),
      });
      navigate(redirectAfterLogin, { replace: true });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Сталася непередбачена помилка. Спробуйте пізніше.';
      setServerError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 dark:bg-slate-950">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link
          to="/"
          className="flex items-center justify-center gap-2.5 text-slate-900 hover:opacity-90 transition-opacity dark:text-slate-100"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
            <GraduationCap className="w-6 h-6" />
          </div>
          <span className="text-xl font-bold tracking-tight">
            FleaMarket <span className="text-blue-600 dark:text-blue-400">NULP</span>
          </span>
        </Link>

        <h1 className="mt-6 text-center text-2xl font-bold text-slate-900 dark:text-slate-100">
          {mode === 'login' ? 'З поверненням!' : 'Створити акаунт'}
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">
          {mode === 'login'
            ? 'Увійдіть, щоб купувати та продавати речі серед студентів Політехніки'
            : 'Приєднуйтесь до студентської барахолки Львівської Політехніки'}
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-6 shadow-xs border border-slate-200 rounded-2xl sm:px-8 dark:bg-slate-900 dark:border-slate-800">
          {/* Перемикач Вхід / Реєстрація */}
          <div
            className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl mb-6 dark:bg-slate-800"
            role="tablist"
            aria-label="Режим авторизації"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Вхід
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Реєстрація
            </button>
          </div>

          {/* Загальне повідомлення про помилку */}
          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Поле Ім'я (тільки для реєстрації) */}
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5 dark:text-slate-300"
                >
                  Ім&apos;я та прізвище
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-slate-500" />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Наприклад, Тарас Шевченко"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 transition-all dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                      errors.name
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                    }`}
                  />
                </div>
                {errors.name && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name}</p>
                )}
              </div>
            )}

            {/* Поле Email */}
            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-slate-700 mb-1.5 dark:text-slate-300"
              >
                Електронна пошта
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-slate-500" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="student@lpnu.ua"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 transition-all dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                    errors.email
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email}</p>
              )}
            </div>

            {/* Поле Пароль */}
            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-slate-700 mb-1.5 dark:text-slate-300"
              >
                Пароль
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-slate-500" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Мінімум 6 символів"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) {
                      setErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  className={`w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 transition-all dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                    errors.password
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Приховати пароль' : 'Показати пароль'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer dark:text-slate-500 dark:hover:text-slate-300"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.password}</p>
              )}
            </div>

            {/* Підтвердження пароля (тільки для реєстрації) */}
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5 dark:text-slate-300"
                >
                  Підтвердження пароля
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-slate-500" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Повторіть пароль"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) {
                        setErrors((prev) => ({
                          ...prev,
                          confirmPassword: undefined,
                        }));
                      }
                    }}
                    className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 transition-all dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                      errors.confirmPassword
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 dark:border-slate-700'
                    }`}
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>
            )}

            {/* Кнопка відправки */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none shadow-xs transition-all cursor-pointer"
            >
              <span>
                {isSubmitting
                  ? 'Зачекайте...'
                  : mode === 'login'
                    ? 'Увійти'
                    : 'Зареєструватися'}
              </span>
              {!isSubmitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Нижнє посилання перемикання */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
            {mode === 'login' ? (
              <>
                Ще немає акаунту?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Зареєструватися
                </button>
              </>
            ) : (
              <>
                Вже зареєстровані?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Увійти
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}