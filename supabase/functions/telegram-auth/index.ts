// Вход через Telegram для сайта Слайдер.
// 1) Вход: проверяет подпись данных Telegram Login Widget токеном бота и выдаёт одноразовый токен входа Supabase.
//    Ищет аккаунт, к которому привязан этот Telegram (app_metadata.telegram_id); если такого нет — создаёт новый.
// 2) Привязка: если в заголовке x-link-token передан токен вошедшего пользователя, Telegram привязывается к его аккаунту.
// Секрет TELEGRAM_BOT_TOKEN задаётся в Supabase: Edge Functions → Secrets. Verify JWT у функции выключен: подпись проверяется здесь.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const ALLOWED_ORIGINS = ['https://bananafun.github.io', 'http://localhost:8765'];
const MAX_AGE_SEC = 24 * 60 * 60;
const AUTO_DOMAIN = '@telegram.bananafun.github.io';

function cors(origin: string | null) {
  const o = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-link-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    'Content-Type': 'application/json'
  };
}

function hex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function verify(data: Record<string, unknown>): Promise<boolean> {
  const { hash, ...rest } = data;
  if (typeof hash !== 'string' || !BOT_TOKEN) return false;
  const check = Object.keys(rest)
    .filter(k => rest[k] !== undefined && rest[k] !== null && rest[k] !== '')
    .sort()
    .map(k => `${k}=${rest[k]}`)
    .join('\n');
  const enc = new TextEncoder();
  const secret = await crypto.subtle.digest('SHA-256', enc.encode(BOT_TOKEN));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, enc.encode(check)));
  if (sig.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ hash.charCodeAt(i);
  const age = Math.floor(Date.now() / 1000) - Number(rest.auth_date);
  return diff === 0 && age >= 0 && age < MAX_AGE_SEC;
}

// deno-lint-ignore no-explicit-any
async function allUsers(admin: any) {
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  let tg: Record<string, unknown>;
  try { tg = await req.json(); } catch { return reply({ error: 'Bad request' }, 400); }
  if (!(await verify(tg))) return reply({ error: 'Telegram signature check failed' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const id = String(tg.id);
  const username = (tg.username as string) ?? null;
  const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ') || (username ? '@' + username : 'Пользователь Telegram');
  const photo = (tg.photo_url as string) ?? null;

  let users;
  try { users = await allUsers(admin); } catch (e) { return reply({ error: String(e) }, 500); }
  // deno-lint-ignore no-explicit-any
  const linked = users.find((u: any) => String(u.app_metadata?.telegram_id ?? '') === id);

  // ---- Привязка Telegram к аккаунту вошедшего пользователя ----
  const linkToken = req.headers.get('x-link-token');
  if (linkToken) {
    const { data: me, error } = await admin.auth.getUser(linkToken);
    if (error || !me?.user) return reply({ error: 'bad_link_token' }, 401);
    if (linked && linked.id !== me.user.id) {
      // Telegram уже привязан к другому аккаунту. Если это автоматически созданный аккаунт — отвязываем его.
      if (!String(linked.email ?? '').endsWith(AUTO_DOMAIN)) return reply({ error: 'already_linked' }, 409);
      await admin.auth.admin.updateUserById(linked.id, { app_metadata: { ...linked.app_metadata, telegram_id: null } });
    }
    const m = me.user.user_metadata ?? {};
    await admin.auth.admin.updateUserById(me.user.id, {
      app_metadata: { ...me.user.app_metadata, telegram_id: id },
      user_metadata: { ...m, telegram_username: username, avatar_url: m.avatar_url || photo }
    });
    return reply({ linked: true });
  }

  // ---- Вход ----
  // deno-lint-ignore no-explicit-any
  let user: any = linked;
  if (!user) {
    const email = `tg${id}${AUTO_DOMAIN}`;
    // deno-lint-ignore no-explicit-any
    user = users.find((u: any) => u.email === email);
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email, email_confirm: true,
        app_metadata: { telegram_id: id },
        user_metadata: { name, provider: 'telegram', telegram_id: id, telegram_username: username, avatar_url: photo }
      });
      if (error || !data?.user) return reply({ error: error?.message ?? 'create failed' }, 500);
      user = data.user;
    } else {
      await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, telegram_id: id } });
    }
  }

  // Обновляем @username и фото из Telegram (имя и свою аватарку не трогаем).
  const um = user.user_metadata ?? {};
  await admin.auth.admin.updateUserById(user.id, {
    user_metadata: { ...um, telegram_username: username, avatar_url: photo || um.avatar_url || null, ...(um.provider === 'telegram' && !um.name ? { name } : {}) }
  });

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  if (error || !data?.properties?.hashed_token) return reply({ error: error?.message ?? 'Could not create session' }, 500);
  return reply({ token_hash: data.properties.hashed_token });
});
