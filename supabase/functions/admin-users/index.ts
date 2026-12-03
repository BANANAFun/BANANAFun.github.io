// Админ-панель сайта Слайдер: список пользователей (кто, когда зарегистрировался и заходил).
// Доступ только аккаунтам из секрета ADMIN_USER_IDS (ID через запятую) или ADMIN_EMAILS (почты через запятую).
// Секреты задаются в Supabase: Edge Functions → Secrets. Verify JWT у функции выключить: токен проверяется здесь.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ALLOWED_ORIGINS = ['https://bananafun.github.io', 'http://localhost:8765'];

function cors(origin: string | null) {
  const o = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    'Content-Type': 'application/json'
  };
}
const list = (name: string) => (Deno.env.get(name) ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return reply({ error: 'no_token' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Кто спрашивает: проверяем токен входа пользователя.
  const { data: me, error: meErr } = await admin.auth.getUser(token);
  if (meErr || !me?.user) return reply({ error: 'bad_token' }, 401);

  const ids = list('ADMIN_USER_IDS');
  const emails = list('ADMIN_EMAILS');
  const isAdmin = ids.includes(me.user.id.toLowerCase()) || (!!me.user.email && emails.includes(me.user.email.toLowerCase()));
  if (!isAdmin) return reply({ error: 'forbidden', your_id: me.user.id, setup: ids.length + emails.length === 0 }, 403);

  // Все пользователи (страницами по 1000).
  const users: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return reply({ error: error.message }, 500);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }

  // Сколько промптов сохранил каждый.
  const counts: Record<string, number> = {};
  const { data: rows } = await admin.from('items').select('user_id').limit(100000);
  (rows ?? []).forEach((r: { user_id: string }) => { counts[r.user_id] = (counts[r.user_id] ?? 0) + 1; });

  const out = users.map(u => {
    const m = u.user_metadata ?? {};
    const tg = m.provider === 'telegram';
    return {
      id: u.id,
      name: m.name || m.full_name || (u.email ?? '').split('@')[0],
      login: tg ? (m.telegram_username ? '@' + m.telegram_username : 'Telegram') : u.email,
      provider: tg ? 'telegram' : 'email',
      avatar: m.custom_avatar || m.avatar_url || null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      confirmed: !!(u.email_confirmed_at || u.confirmed_at),
      prompts: counts[u.id] ?? 0
    };
  });
  return reply({ users: out, generated_at: new Date().toISOString() });
});
