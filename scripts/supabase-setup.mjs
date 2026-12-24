#!/usr/bin/env node
/**
 * سكربت إعداد Supabase المحلي — LUDO DZ (Phase 3.7F)
 *
 * يشغّله مالك المشروع على جهازه. مفاتيح Supabase تُقرأ من البيئة أو ملف
 * `.env` المحلي وتبقى على جهازه فقط — لا تُطبع كاملة ولا تُرسل لأي طرف.
 *
 * الاستخدام:
 *   node scripts/supabase-setup.mjs            ← فحص الاتصال والجدول فقط
 *   node scripts/supabase-setup.mjs --init     ← فحص + إنشاء الجدول (يحتاج
 *                                                SUPABASE_ACCESS_TOKEN من:
 *                                                supabase.com/dashboard/account/tokens)
 *
 * المتغيرات (في البيئة أو .env):
 *   SUPABASE_URL=https://YOUR-PROJECT.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=...            (سري — لا تشاركه)
 *   SUPABASE_ACCESS_TOKEN=...               (اختياري، لوضع --init فقط)
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv.includes('--init') ? 'init' : 'verify';

// --- تحميل .env المحلي إن وُجد (بدون أي مكتبات) -----------------------
function loadDotEnv() {
  const file = path.join(root, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] === undefined) {
      process.env[key] = raw.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}
loadDotEnv();

const SUPABASE_URL = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN?.trim();

function mask(secret) {
  if (!secret) return '(غير مضبوط)';
  return secret.length <= 8 ? '***' : `${secret.slice(0, 6)}… (${secret.length} حرفاً)`;
}

function fail(message, hint) {
  console.error(`✗ ${message}`);
  if (hint) console.error(`  ${hint}`);
  process.exit(1);
}

async function verifyTable() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ludo_state?select=id`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (res.ok) {
    const rows = await res.json().catch(() => []);
    console.log(
      Array.isArray(rows) && rows.length > 0
        ? '✓ الاتصال ناجح — جدول ludo_state موجود وفيه بيانات.'
        : '✓ الاتصال ناجح — جدول ludo_state موجود (فارغ حالياً، طبيعي قبل أول تشغيل للخادم).',
    );
    return true;
  }
  let detail = '';
  try {
    detail = JSON.stringify(await res.json());
  } catch {
    detail = '';
  }
  console.error(`✗ الاتصال وصل لكن الجدول غير جاهز (HTTP ${res.status}) ${detail}`);
  console.error('  الحل: افتح Supabase ← SQL Editor ← الصق supabase/schema.sql ← Run، أو شغّل هذا السكربت بـ --init');
  return false;
}

async function initSchema() {
  if (!ACCESS_TOKEN) {
    fail(
      '--init يحتاج SUPABASE_ACCESS_TOKEN (Personal Access Token)',
      'أنشئه من supabase.com/dashboard/account/tokens ثم ضعه في .env المحلي فقط (لا تشاركه أبداً)',
    );
  }
  const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
  const schemaPath = path.join(root, 'supabase', 'schema.sql');
  if (!existsSync(schemaPath)) fail(`ملف المخطط غير موجود: ${schemaPath}`);
  const query = readFileSync(schemaPath, 'utf-8');
  console.log(`… إنشاء الجدول في المشروع ${ref} عبر Management API`);
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    let detail = '';
    try {
      detail = JSON.stringify(await res.json());
    } catch {
      detail = '';
    }
    fail(`فشل تنفيذ المخطط (HTTP ${res.status})`, detail);
  }
  console.log('✓ تم تنفيذ المخطط بنجاح.');
}

async function main() {
  console.log('فحص إعداد Supabase — LUDO DZ');
  console.log(`  SUPABASE_URL:            ${SUPABASE_URL ?? '(غير مضبوط)'}`);
  console.log(`  SERVICE_ROLE_KEY:        ${mask(SERVICE_KEY)}`);
  console.log(`  ACCESS_TOKEN (لـ --init): ${mask(ACCESS_TOKEN)}`);
  if (!SUPABASE_URL || !SERVICE_KEY) {
    fail(
      'SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY مطلوبان',
      'انسخهما من Supabase ← Settings ← API وضعهما في ملف .env المحلي (انظر .env.example) — لا تلصقهما في أي محادثة',
    );
  }
  if (mode === 'init') await initSchema();
  const ok = await verifyTable();
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error('✗ خطأ غير متوقع:', err?.message ?? err);
  process.exit(1);
});
