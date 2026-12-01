// Вход через Telegram для сайта Слайдер.
// Проверяет подпись данных от Telegram Login Widget токеном бота и выдаёт одноразовую ссылку входа Supabase.
// Секрет TELEGRAM_BOT_TOKEN задаётся в Supabase: Edge Functions → Secrets. Токен бота в код не вставлять.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const ALLOWED_ORIGINS = ['https://bananafun.github.io', 'http://localhost:8765'];
const MAX_AGE_SEC = 24 * 60 * 60;

function cors(origin: string | null) {
  const o = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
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

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });

  let tg: Record<string, unknown>;
  try { tg = await req.json(); } catch { return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400, headers }); }
  if (!(await verify(tg))) return new Response(JSON.stringify({ error: 'Telegram signature check failed' }), { status: 401, headers });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const id = String(tg.id);
  const email = `tg${id}@telegram.bananafun.github.io`;
  const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ') || (tg.username ? '@' + tg.username : 'Пользователь Telegram');
  const meta = { name, provider: 'telegram', telegram_id: id, telegram_username: tg.username ?? null, avatar_url: tg.photo_url ?? null };

  // Создаём пользователя при первом входе (если уже есть — ошибку игнорируем).
  await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !data?.properties?.hashed_token) {
    return new Response(JSON.stringify({ error: error?.message ?? 'Could not create session' }), { status: 500, headers });
  }
  // Обновляем имя и аватар, если они поменялись в Telegram.
  if (data.user) await admin.auth.admin.updateUserById(data.user.id, { user_metadata: { ...data.user.user_metadata, ...meta } });

  return new Response(JSON.stringify({ token_hash: data.properties.hashed_token }), { headers });
});
