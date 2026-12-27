import { useContext, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { observer } from 'mobx-react-lite';
import { Book } from 'lucide-react';
import { Context } from '../context';
import { googleConfiguration } from '../http/userAPI';
import { getApiBase } from '../utils/apiBase';
import { MAIN_ROUTE } from '../utils/consts';

const errors: Record<string, string> = {
  google_not_configured: 'Вход через Google ещё не настроен. Укажите параметры OAuth-клиента на сервере.',
  google_failed: 'Не удалось завершить вход через Google. Попробуйте ещё раз.',
};

const AuthPage = observer(() => {
  const { user } = useContext(Context)!;
  const [params] = useSearchParams();
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    googleConfiguration()
      .then((data: { configured: boolean }) => setConfigured(data.configured))
      .catch(() => setError('Не удалось проверить доступность входа. Обновите страницу.'))
      .finally(() => setLoading(false));
  }, []);

  if (user.isAuth) return <Navigate to={MAIN_ROUTE} replace />;
  const message = errors[params.get('error') || ''] || error;
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-[#f5f0e6]">
      <div className="w-full max-w-md bg-white p-8 rounded-3xl border border-stone-200 shadow-xl">
        <div className="flex justify-center mb-5"><Book size={40} className="text-primary-600" /></div>
        <h1 className="text-3xl font-bold text-stone-900 text-center">Вход в библиотеку</h1>
        <p className="text-stone-600 mt-4 mb-6">
          Используйте аккаунт Google, чтобы читать книги, сохранять прогресс и вести личные списки.
          При первом входе профиль создаётся автоматически.
        </p>
        {message && <p role="alert" className="text-sm text-red-700 mb-4">{message}</p>}
        {!loading && !configured && !message && (
          <p role="status" className="text-sm text-stone-600 mb-4">
            Вход будет доступен после настройки OAuth-клиента Google владельцем библиотеки.
          </p>
        )}
        <button
          type="button"
          disabled={loading || !configured}
          onClick={() => window.location.assign(`${getApiBase().replace(/\/$/, '')}/users/google`)}
          className="w-full py-3 px-5 rounded-xl border border-stone-300 bg-white font-semibold hover:bg-stone-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Проверка подключения…' : 'Войти через Google'}
        </button>
        <Link to={MAIN_ROUTE} className="block mt-6 text-center text-primary-700">Вернуться в каталог</Link>
      </div>
    </div>
  );
});

export default AuthPage;
