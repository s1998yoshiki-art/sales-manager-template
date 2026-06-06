// 営業管理API — Hono/Workers版
// HP制作事業の営業先（companies）と接触履歴（contact_logs）を管理する。
// `contacts` テーブル（外部HPからの問い合わせ受信箱）とは別管理。
import { Hono } from 'hono';
import type { Env } from '../db';
import { getDb } from '../db';

const app = new Hono<{ Bindings: Env }>();

// 1 Workerインスタンスあたり1回 CREATE TABLE を流す
let initialized = false;
async function ensureTables(db: ReturnType<typeof getDb>) {
  if (initialized) return;
  await db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      industry TEXT,
      area TEXT,
      gmap_rating REAL,
      review_count TEXT,
      hp_status TEXT,
      contact_method TEXT,
      priority TEXT CHECK(priority IN ('A','B','C')),
      status TEXT CHECK(status IN ('未着手','連絡中','反応あり','商談中','受注','失注')) DEFAULT '未着手',
      person_name TEXT,
      phone TEXT,
      email TEXT,
      sns TEXT,
      demo_url TEXT,
      last_contact_date TEXT,
      last_contact_method TEXT,
      next_action TEXT,
      next_date TEXT,
      deal_amount INTEGER,
      memo TEXT,
      source TEXT,
      hp_issues TEXT DEFAULT '[]',
      progress_flags TEXT DEFAULT '[]',
      unknown_27th_column TEXT,
      maintenance_plan TEXT,
      maintenance_monthly_fee INTEGER,
      maintenance_started_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  // 既存テーブルへの JSON 配列カラム追加（既に存在する場合はエラー無視）
  for (const ddl of [
    `ALTER TABLE companies ADD COLUMN hp_issues TEXT DEFAULT '[]'`,
    `ALTER TABLE companies ADD COLUMN progress_flags TEXT DEFAULT '[]'`,
    `ALTER TABLE companies ADD COLUMN unknown_27th_column TEXT`,
    `ALTER TABLE companies ADD COLUMN maintenance_plan TEXT`,
    `ALTER TABLE companies ADD COLUMN maintenance_monthly_fee INTEGER`,
    `ALTER TABLE companies ADD COLUMN maintenance_started_at TEXT`,
  ]) {
    try {
      await db.exec(ddl);
    } catch (_e) {
      // カラム既存時のエラーは想定内
    }
  }
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_companies_priority ON companies(priority)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_companies_status ON companies(status)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_companies_next_date ON companies(next_date)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_companies_industry ON companies(industry)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_companies_area ON companies(area)`);
  await db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_name_area ON companies(name, COALESCE(area, ''))`);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS contact_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      contacted_at TEXT NOT NULL,
      method TEXT,
      summary TEXT,
      outcome TEXT,
      next_action TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
    );
  `);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_contact_logs_company ON contact_logs(company_id)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_contact_logs_contacted ON contact_logs(contacted_at)`);
  initialized = true;
}

const VALID_PRIORITY = ['A', 'B', 'C'] as const;
const VALID_STATUS = [
  '未着手',
  '連絡中',
  '反応あり',
  '商談中',
  '受注',
  '失注',
] as const;

type CompanyInput = {
  name?: string;
  industry?: string | null;
  area?: string | null;
  gmap_rating?: number | string | null;
  review_count?: string | null;
  hp_status?: string | null;
  contact_method?: string | null;
  priority?: string | null;
  status?: string | null;
  person_name?: string | null;
  phone?: string | null;
  email?: string | null;
  sns?: string | null;
  demo_url?: string | null;
  last_contact_date?: string | null;
  last_contact_method?: string | null;
  next_action?: string | null;
  next_date?: string | null;
  deal_amount?: number | string | null;
  memo?: string | null;
  source?: string | null;
  hp_issues?: string[] | string | null;
  progress_flags?: string[] | string | null;
  unknown_27th_column?: string | null;
  maintenance_plan?: string | null;
  maintenance_monthly_fee?: number | string | null;
  maintenance_started_at?: string | null;
};

const VALID_MAINTENANCE_PLAN = ['none', 'light', 'standard', 'premium', 'custom'] as const;
function normalizeMaintenancePlan(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return (VALID_MAINTENANCE_PLAN as readonly string[]).includes(s) ? s : null;
}

// HP状況のチェックボックス候補（フロント／バックの正本）
const HP_ISSUE_OPTIONS = [
  'HPなし',
  '明らかに古いデザイン',
  'スマホ最適化なし',
  'SSL未対応',
  'お問い合わせフォームなし',
  '表示速度遅い',
  '写真品質が低い',
  '中間サービス依存',
  'ブログ・更新が止まっている',
  '予約システムなし',
] as const;


// 営業進捗フラグのチェックボックス候補（フロント／バックの正本）
const PROGRESS_FLAG_OPTIONS = [
  'HP制作済み',
  'LINE文面起案済み',
  'DM文面準備済み',
  'LINE送信済み',
  'メール送信済み',
  'フォーム送信済み',
  '料金改定再送済み',
  '再送不要確認済み',
  'IG DM送信済み',
  '反応あり',
  '商談化',
  '失注',
] as const;

const PROGRESS_FLAG_ALIASES: Record<string, string> = {
  HP問合せフォーム送信済み: 'フォーム送信済み',
  お問い合わせフォーム送信済み: 'フォーム送信済み',
  問合せフォーム送信済み: 'フォーム送信済み',
  フォーム送信完了: 'フォーム送信済み',
};

function optionArrayToJson(v: unknown, options: readonly string[], aliases: Record<string, string> = {}): string {
  let arr: unknown[] = [];
  if (Array.isArray(v)) {
    arr = v;
  } else if (typeof v === 'string' && v.trim() !== '') {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      // JSON でない CSV 等は区切り文字で分割して候補値として扱う
      arr = v.split(/[、,\n]/);
    }
  }
  const allowed = new Set<string>(options);
  const cleaned = arr
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .map((x) => aliases[x] ?? x)
    .filter((x) => x !== '' && allowed.has(x));
  // 重複除去（順序は許可リストの並び）
  const set = new Set(cleaned);
  const ordered = options.filter((o) => set.has(o));
  return JSON.stringify(ordered);
}

// hp_issues を JSON 文字列に正規化（不正値・未知タグは除外）
function hpIssuesToJson(v: unknown): string {
  return optionArrayToJson(v, HP_ISSUE_OPTIONS);
}

// progress_flags を JSON 文字列に正規化（不正値・未知タグは除外）
function progressFlagsToJson(v: unknown): string {
  return optionArrayToJson(v, PROGRESS_FLAG_OPTIONS, PROGRESS_FLAG_ALIASES);
}

type LogInput = {
  contacted_at?: string;
  method?: string | null;
  summary?: string | null;
  outcome?: string | null;
  next_action?: string | null;
};

function toNumOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function strOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

const COMPANY_FIELD_ALIASES: Record<keyof CompanyInput, string[]> = {
  name: ['name', '会社名', '企業名', '店舗名'],
  industry: ['industry', '業種カテゴリ', '業種'],
  area: ['area', '所在地', 'エリア', '住所'],
  gmap_rating: ['gmap_rating', 'Google Map評価', 'Googleマップ評価', 'GMap評価'],
  review_count: ['review_count', '口コミ件数', 'レビュー件数'],
  hp_status: ['hp_status', 'HP状況', 'HP補足メモ', 'HP状況メモ'],
  contact_method: ['contact_method', '連絡手段', '推奨連絡手段'],
  priority: ['priority', '狙い目', '優先度'],
  status: ['status', '営業ステータス', 'ステータス'],
  person_name: ['person_name', '担当者名', '代表者名', '担当/代表者名'],
  phone: ['phone', '電話番号', '電話'],
  email: ['email', 'メールアドレス', 'メール'],
  sns: ['sns', 'インスタ/LINE等', 'SNS', 'Instagram/LINE等'],
  demo_url: ['demo_url', 'デモサイトURL', 'デモURL'],
  last_contact_date: ['last_contact_date', '最終接触日'],
  last_contact_method: ['last_contact_method', '最終接触方法', '最終接触手段'],
  next_action: ['next_action', '次回アクション', '次アクション'],
  next_date: ['next_date', '次回予定日', '次回日付'],
  deal_amount: ['deal_amount', '受注金額', '契約金額'],
  memo: ['memo', 'メモ・備考', 'メモ', '備考'],
  source: ['source', '出典', '情報源'],
  hp_issues: ['hp_issues', 'HP課題', 'HP状況タグ'],
  progress_flags: ['progress_flags', '進捗フラグ', '営業進捗フラグ'],
  unknown_27th_column: ['unknown_27th_column', '未分類カラム', '27番目カラム', '27th_column'],
  maintenance_plan: ['maintenance_plan', '保守プラン', '保守契約プラン'],
  maintenance_monthly_fee: ['maintenance_monthly_fee', '月額保守料', '月額保守', '保守月額'],
  maintenance_started_at: ['maintenance_started_at', '保守開始日', '保守契約開始日'],
};

function normalizeCompanyInput(row: CompanyInput & Record<string, unknown>): CompanyInput {
  const normalized: CompanyInput = { ...row };
  for (const [field, aliases] of Object.entries(COMPANY_FIELD_ALIASES) as Array<[keyof CompanyInput, string[]]>) {
    if (normalized[field] !== undefined) continue;
    for (const alias of aliases) {
      if (row[alias] !== undefined) {
        normalized[field] = row[alias] as never;
        break;
      }
    }
  }
  return normalized;
}

// ─── ダッシュボード（/:id より先に登録） ───
// GET /api/sales/dashboard
app.get('/sales/dashboard', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);

    // A判定残数：priority='A' かつ status in ('未着手','連絡中','反応あり','商談中')
    const aRemainRow = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM companies WHERE priority = 'A' AND status IN ('未着手','連絡中','反応あり','商談中')`,
    );
    const aRemaining = Number(aRemainRow?.cnt ?? 0);

    // 今月の月初・翌月初（JST想定だが TEXT 比較なので YYYY-MM-DD で十分）
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth(); // 0-indexed
    const monthStart = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const nextMonth = m === 11 ? `${y + 1}-01-01` : `${y}-${String(m + 2).padStart(2, '0')}-01`;

    // 今月接触数：contact_logs.contacted_at が当月
    const contactRow = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM contact_logs WHERE substr(contacted_at,1,10) >= ? AND substr(contacted_at,1,10) < ?`,
      monthStart,
      nextMonth,
    );
    const monthlyContacts = Number(contactRow?.cnt ?? 0);

    // 今月成約数：status='受注' かつ updated_at が当月（簡易判定）
    const dealRow = await db.get<{ cnt: number; sum: number }>(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(deal_amount), 0) AS sum
       FROM companies WHERE status = '受注' AND substr(updated_at,1,10) >= ? AND substr(updated_at,1,10) < ?`,
      monthStart,
      nextMonth,
    );
    const monthlyDeals = Number(dealRow?.cnt ?? 0);
    const monthlyDealAmount = Number(dealRow?.sum ?? 0);

    // 累計受注金額：status='受注' かつ deal_amount が正の値の会社のみ加算
    const totalDealAmountRow = await db.get<{ sum: number }>(
      `SELECT COALESCE(SUM(deal_amount), 0) AS sum
       FROM companies
       WHERE status = '受注' AND deal_amount IS NOT NULL AND deal_amount > 0`,
    );
    const totalDealAmount = Number(totalDealAmountRow?.sum ?? 0);

    // 成約率：累計（受注 / 受注+失注）
    const totalRow = await db.get<{ won: number; lost: number; total: number }>(
      `SELECT
         SUM(CASE WHEN status = '受注' THEN 1 ELSE 0 END) AS won,
         SUM(CASE WHEN status = '失注' THEN 1 ELSE 0 END) AS lost,
         COUNT(*) AS total
       FROM companies`,
    );
    const won = Number(totalRow?.won ?? 0);
    const lost = Number(totalRow?.lost ?? 0);
    const closedTotal = won + lost;
    const winRate = closedTotal > 0 ? Math.round((won / closedTotal) * 1000) / 10 : 0;

    // MRR（月次継続収益）：保守プランが 'none' 以外で、かつ月額が入力済みの案件の合計
    const mrrRow = await db.get<{ sum: number; cnt: number }>(
      `SELECT COALESCE(SUM(maintenance_monthly_fee), 0) AS sum, COUNT(*) AS cnt
       FROM companies
       WHERE maintenance_plan IS NOT NULL
         AND maintenance_plan <> ''
         AND maintenance_plan <> 'none'
         AND maintenance_monthly_fee IS NOT NULL
         AND maintenance_monthly_fee > 0`,
    );
    const mrr = Number(mrrRow?.sum ?? 0);
    const mrrCustomers = Number(mrrRow?.cnt ?? 0);

    return c.json({
      success: true,
      data: {
        a_remaining: aRemaining,
        monthly_contacts: monthlyContacts,
        monthly_deals: monthlyDeals,
        monthly_deal_amount: monthlyDealAmount,
        total_deal_amount: totalDealAmount,
        win_rate: winRate,
        total: Number(totalRow?.total ?? 0),
        mrr,
        mrr_customers: mrrCustomers,
      },
    });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// GET /api/sales/stats — フィルタ用統計（業種・エリア・ステータス・優先度ごとの件数）
app.get('/sales/stats', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const byIndustry = await db.all(
      `SELECT industry, COUNT(*) AS cnt FROM companies WHERE industry IS NOT NULL AND industry <> '' GROUP BY industry ORDER BY cnt DESC`,
    );
    const byArea = await db.all(
      `SELECT area, COUNT(*) AS cnt FROM companies WHERE area IS NOT NULL AND area <> '' GROUP BY area ORDER BY cnt DESC`,
    );
    const byStatus = await db.all(
      `SELECT status, COUNT(*) AS cnt FROM companies GROUP BY status`,
    );
    const byPriority = await db.all(
      `SELECT priority, COUNT(*) AS cnt FROM companies WHERE priority IS NOT NULL GROUP BY priority`,
    );
    return c.json({
      success: true,
      data: { byIndustry, byArea, byStatus, byPriority },
    });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// GET /api/sales/export — CSV書き出し
app.get('/sales/export', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const rows = await db.all<Record<string, unknown>>(
      `SELECT * FROM companies ORDER BY id ASC`,
    );
    const headers = [
      'id', 'name', 'industry', 'area', 'gmap_rating', 'review_count',
      'hp_status', 'hp_issues', 'progress_flags', 'unknown_27th_column', 'contact_method', 'priority', 'status',
      'person_name', 'phone', 'email', 'sns', 'demo_url',
      'last_contact_date', 'last_contact_method', 'next_action', 'next_date',
      'deal_amount', 'memo', 'source',
      'maintenance_plan', 'maintenance_monthly_fee', 'maintenance_started_at',
      'created_at', 'updated_at',
    ];
    const escape = (v: unknown): string => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const lines = [headers.join(',')];
    for (const row of rows) {
      lines.push(headers.map(h => escape(row[h])).join(','));
    }
    const csv = '﻿' + lines.join('\n'); // BOM付きでExcel対応
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="sales-companies-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// POST /api/sales/import-csv — CSV一括インポート（JSON配列を受け取る形式）
// body: { rows: CompanyInput[] }
// 重複（name + area）はスキップ
app.post('/sales/import-csv', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const body = await c.req.json<{ rows?: Array<CompanyInput & Record<string, unknown>> }>();
    const rows = Array.isArray(body?.rows) ? body.rows.map(normalizeCompanyInput) : [];
    if (rows.length === 0) {
      return c.json({ success: false, error: 'rows が空です' }, 400);
    }

    let inserted = 0;
    let skipped = 0;
    const errors: Array<{ name?: string; error: string }> = [];

    for (const r of rows) {
      try {
        const name = strOrNull(r.name);
        if (!name) {
          skipped++;
          errors.push({ name: r.name ?? '', error: 'name が空' });
          continue;
        }
        const area = strOrNull(r.area);
        // 重複チェック（name + area で同一とみなす）
        const existing = await db.get(
          `SELECT id FROM companies WHERE name = ? AND COALESCE(area,'') = COALESCE(?, '')`,
          name,
          area,
        );
        if (existing) {
          skipped++;
          continue;
        }
        const priority = (() => {
          const p = strOrNull(r.priority);
          if (!p) return null;
          return VALID_PRIORITY.includes(p as (typeof VALID_PRIORITY)[number]) ? p : null;
        })();
        const status = (() => {
          const s = strOrNull(r.status);
          if (!s) return '未着手';
          return VALID_STATUS.includes(s as (typeof VALID_STATUS)[number]) ? s : '未着手';
        })();

        await db.run(
          `INSERT INTO companies (
             name, industry, area, gmap_rating, review_count, hp_status,
             contact_method, priority, status, person_name, phone, email,
             sns, demo_url, last_contact_date, last_contact_method,
             next_action, next_date, deal_amount, memo, source, hp_issues, progress_flags, unknown_27th_column,
             maintenance_plan, maintenance_monthly_fee, maintenance_started_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          name,
          strOrNull(r.industry),
          area,
          toNumOrNull(r.gmap_rating),
          strOrNull(r.review_count),
          strOrNull(r.hp_status),
          strOrNull(r.contact_method),
          priority,
          status,
          strOrNull(r.person_name),
          strOrNull(r.phone),
          strOrNull(r.email),
          strOrNull(r.sns),
          strOrNull(r.demo_url),
          strOrNull(r.last_contact_date),
          strOrNull(r.last_contact_method),
          strOrNull(r.next_action),
          strOrNull(r.next_date),
          toNumOrNull(r.deal_amount),
          strOrNull(r.memo),
          strOrNull(r.source),
          hpIssuesToJson(r.hp_issues),
          progressFlagsToJson(r.progress_flags),
          strOrNull(r.unknown_27th_column),
          normalizeMaintenancePlan(r.maintenance_plan),
          toNumOrNull(r.maintenance_monthly_fee),
          strOrNull(r.maintenance_started_at),
        );
        inserted++;
      } catch (e) {
        errors.push({ name: r.name ?? '', error: (e as Error).message });
      }
    }

    return c.json({ success: true, data: { inserted, skipped, errors } });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// GET /api/sales/companies — 一覧
app.get('/sales/companies', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const priority = c.req.query('priority');
    const status = c.req.query('status');
    const industry = c.req.query('industry');
    const area = c.req.query('area');
    const q = c.req.query('q');
    const order = c.req.query('order') || 'priority';

    let sql = 'SELECT * FROM companies WHERE 1=1';
    const params: unknown[] = [];
    if (priority) {
      sql += ' AND priority = ?';
      params.push(priority);
    }
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (industry) {
      sql += ' AND industry = ?';
      params.push(industry);
    }
    if (area) {
      sql += ' AND area LIKE ?';
      params.push(`%${area}%`);
    }
    if (q) {
      sql += ' AND (name LIKE ? OR industry LIKE ? OR area LIKE ? OR memo LIKE ?)';
      const kw = `%${q}%`;
      params.push(kw, kw, kw, kw);
    }
    // ソート
    if (order === 'next_date_asc') {
      sql += ' ORDER BY (next_date IS NULL), next_date ASC, priority ASC, id ASC';
    } else if (order === 'last_contact_desc') {
      sql += ' ORDER BY (last_contact_date IS NULL), last_contact_date DESC, priority ASC, id ASC';
    } else if (order === 'created_desc') {
      sql += ' ORDER BY created_at DESC, id DESC';
    } else {
      // デフォルト：優先度A→B→C→null、そのあと next_date 昇順、id
      sql += ` ORDER BY
        CASE priority WHEN 'A' THEN 0 WHEN 'B' THEN 1 WHEN 'C' THEN 2 ELSE 3 END,
        (next_date IS NULL), next_date ASC, id ASC`;
    }

    const companies = await db.all(sql, ...(params as never[]));
    return c.json({ success: true, data: companies });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// POST /api/sales/companies — 1社追加
app.post('/sales/companies', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const rawBody = await c.req.json<CompanyInput & Record<string, unknown>>();
    const body = normalizeCompanyInput(rawBody);
    const name = strOrNull(body.name);
    if (!name) return c.json({ success: false, error: 'name は必須です' }, 400);

    const priority = (() => {
      const p = strOrNull(body.priority);
      if (!p) return null;
      if (!VALID_PRIORITY.includes(p as (typeof VALID_PRIORITY)[number])) {
        throw new Error(`priority は ${VALID_PRIORITY.join('/')} のいずれか`);
      }
      return p;
    })();
    const status = (() => {
      const s = strOrNull(body.status);
      if (!s) return '未着手';
      if (!VALID_STATUS.includes(s as (typeof VALID_STATUS)[number])) {
        throw new Error(`status は ${VALID_STATUS.join('/')} のいずれか`);
      }
      return s;
    })();

    const result = await db.run(
      `INSERT INTO companies (
         name, industry, area, gmap_rating, review_count, hp_status,
         contact_method, priority, status, person_name, phone, email,
         sns, demo_url, last_contact_date, last_contact_method,
         next_action, next_date, deal_amount, memo, source, hp_issues, progress_flags, unknown_27th_column,
         maintenance_plan, maintenance_monthly_fee, maintenance_started_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      name,
      strOrNull(body.industry),
      strOrNull(body.area),
      toNumOrNull(body.gmap_rating),
      strOrNull(body.review_count),
      strOrNull(body.hp_status),
      strOrNull(body.contact_method),
      priority,
      status,
      strOrNull(body.person_name),
      strOrNull(body.phone),
      strOrNull(body.email),
      strOrNull(body.sns),
      strOrNull(body.demo_url),
      strOrNull(body.last_contact_date),
      strOrNull(body.last_contact_method),
      strOrNull(body.next_action),
      strOrNull(body.next_date),
      toNumOrNull(body.deal_amount),
      strOrNull(body.memo),
      strOrNull(body.source),
      hpIssuesToJson(body.hp_issues),
      progressFlagsToJson(body.progress_flags),
      strOrNull(body.unknown_27th_column),
      normalizeMaintenancePlan(body.maintenance_plan),
      toNumOrNull(body.maintenance_monthly_fee),
      strOrNull(body.maintenance_started_at),
    );
    const created = await db.get(
      'SELECT * FROM companies WHERE id = ?',
      result.lastInsertRowid as never,
    );
    return c.json({ success: true, data: created }, 201);
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// GET /api/sales/companies/:id — 詳細（履歴も同梱）
app.get('/sales/companies/:id', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const id = c.req.param('id');
    const company = await db.get('SELECT * FROM companies WHERE id = ?', id);
    if (!company) return c.json({ success: false, error: '営業先が見つかりません' }, 404);
    const logs = await db.all(
      `SELECT * FROM contact_logs WHERE company_id = ? ORDER BY contacted_at DESC, id DESC`,
      id,
    );
    return c.json({ success: true, data: { ...(company as object), logs } });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// PATCH /api/sales/companies/:id — 更新（部分更新）
app.patch('/sales/companies/:id', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const id = c.req.param('id');
    const existing = await db.get('SELECT * FROM companies WHERE id = ?', id);
    if (!existing) return c.json({ success: false, error: '営業先が見つかりません' }, 404);

    const rawBody = await c.req.json<CompanyInput & Record<string, unknown>>();
    const body = normalizeCompanyInput(rawBody);
    if (body.priority && !VALID_PRIORITY.includes(body.priority as (typeof VALID_PRIORITY)[number])) {
      return c.json({ success: false, error: `priority は ${VALID_PRIORITY.join('/')} のいずれか` }, 400);
    }
    if (body.status && !VALID_STATUS.includes(body.status as (typeof VALID_STATUS)[number])) {
      return c.json({ success: false, error: `status は ${VALID_STATUS.join('/')} のいずれか` }, 400);
    }

    // JSON 配列カラムは空配列もそのまま保存したいので、フラグ列で「指定があったか」を渡す。
    // フラグが 1 なら指定された JSON を、0 なら現在値を維持する。
    const hpIssuesProvided = body.hp_issues !== undefined ? 1 : 0;
    const hpIssuesJson = body.hp_issues !== undefined ? hpIssuesToJson(body.hp_issues) : '[]';
    const progressFlagsProvided = body.progress_flags !== undefined ? 1 : 0;
    const progressFlagsJson = body.progress_flags !== undefined ? progressFlagsToJson(body.progress_flags) : '[]';

    await db.run(
      `UPDATE companies SET
         name = COALESCE(?, name),
         industry = COALESCE(?, industry),
         area = COALESCE(?, area),
         gmap_rating = COALESCE(?, gmap_rating),
         review_count = COALESCE(?, review_count),
         hp_status = COALESCE(?, hp_status),
         contact_method = COALESCE(?, contact_method),
         priority = COALESCE(?, priority),
         status = COALESCE(?, status),
         person_name = COALESCE(?, person_name),
         phone = COALESCE(?, phone),
         email = COALESCE(?, email),
         sns = COALESCE(?, sns),
         demo_url = COALESCE(?, demo_url),
         last_contact_date = COALESCE(?, last_contact_date),
         last_contact_method = COALESCE(?, last_contact_method),
         next_action = COALESCE(?, next_action),
         next_date = COALESCE(?, next_date),
         deal_amount = COALESCE(?, deal_amount),
         memo = COALESCE(?, memo),
         source = COALESCE(?, source),
         unknown_27th_column = COALESCE(?, unknown_27th_column),
         maintenance_plan = CASE WHEN ? = 1 THEN ? ELSE maintenance_plan END,
         maintenance_monthly_fee = CASE WHEN ? = 1 THEN ? ELSE maintenance_monthly_fee END,
         maintenance_started_at = CASE WHEN ? = 1 THEN ? ELSE maintenance_started_at END,
         hp_issues = CASE WHEN ? = 1 THEN ? ELSE hp_issues END,
         progress_flags = CASE WHEN ? = 1 THEN ? ELSE progress_flags END,
         updated_at = datetime('now')
       WHERE id = ?`,
      body.name === undefined ? null : strOrNull(body.name),
      body.industry === undefined ? null : strOrNull(body.industry),
      body.area === undefined ? null : strOrNull(body.area),
      body.gmap_rating === undefined ? null : toNumOrNull(body.gmap_rating),
      body.review_count === undefined ? null : strOrNull(body.review_count),
      body.hp_status === undefined ? null : strOrNull(body.hp_status),
      body.contact_method === undefined ? null : strOrNull(body.contact_method),
      body.priority === undefined ? null : strOrNull(body.priority),
      body.status === undefined ? null : strOrNull(body.status),
      body.person_name === undefined ? null : strOrNull(body.person_name),
      body.phone === undefined ? null : strOrNull(body.phone),
      body.email === undefined ? null : strOrNull(body.email),
      body.sns === undefined ? null : strOrNull(body.sns),
      body.demo_url === undefined ? null : strOrNull(body.demo_url),
      body.last_contact_date === undefined ? null : strOrNull(body.last_contact_date),
      body.last_contact_method === undefined ? null : strOrNull(body.last_contact_method),
      body.next_action === undefined ? null : strOrNull(body.next_action),
      body.next_date === undefined ? null : strOrNull(body.next_date),
      body.deal_amount === undefined ? null : toNumOrNull(body.deal_amount),
      body.memo === undefined ? null : strOrNull(body.memo),
      body.source === undefined ? null : strOrNull(body.source),
      body.unknown_27th_column === undefined ? null : strOrNull(body.unknown_27th_column),
      body.maintenance_plan === undefined ? 0 : 1,
      body.maintenance_plan === undefined ? null : normalizeMaintenancePlan(body.maintenance_plan),
      body.maintenance_monthly_fee === undefined ? 0 : 1,
      body.maintenance_monthly_fee === undefined ? null : toNumOrNull(body.maintenance_monthly_fee),
      body.maintenance_started_at === undefined ? 0 : 1,
      body.maintenance_started_at === undefined ? null : strOrNull(body.maintenance_started_at),
      hpIssuesProvided,
      hpIssuesJson,
      progressFlagsProvided,
      progressFlagsJson,
      id,
    );
    const updated = await db.get('SELECT * FROM companies WHERE id = ?', id);
    return c.json({ success: true, data: updated });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// DELETE /api/sales/companies/:id
app.delete('/sales/companies/:id', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const id = c.req.param('id');
    const result = await db.run('DELETE FROM companies WHERE id = ?', id);
    if (result.changes === 0) {
      return c.json({ success: false, error: '営業先が見つかりません' }, 404);
    }
    return c.json({ success: true, data: { deleted: true, id: Number(id) } });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// POST /api/sales/companies/:id/logs — 接触履歴追加
app.post('/sales/companies/:id/logs', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const id = c.req.param('id');
    const company = await db.get('SELECT * FROM companies WHERE id = ?', id);
    if (!company) return c.json({ success: false, error: '営業先が見つかりません' }, 404);

    const body = await c.req.json<LogInput>();
    const contacted_at = strOrNull(body.contacted_at) ?? new Date().toISOString().slice(0, 16).replace('T', ' ');
    const method = strOrNull(body.method);
    const summary = strOrNull(body.summary);
    const outcome = strOrNull(body.outcome);
    const next_action = strOrNull(body.next_action);

    const result = await db.run(
      `INSERT INTO contact_logs (company_id, contacted_at, method, summary, outcome, next_action)
       VALUES (?, ?, ?, ?, ?, ?)`,
      Number(id),
      contacted_at,
      method,
      summary,
      outcome,
      next_action,
    );
    // companies 側の last_contact_* / next_action を同期更新
    await db.run(
      `UPDATE companies SET
         last_contact_date = ?,
         last_contact_method = COALESCE(?, last_contact_method),
         next_action = COALESCE(?, next_action),
         updated_at = datetime('now')
       WHERE id = ?`,
      contacted_at.slice(0, 10),
      method,
      next_action,
      id,
    );
    const log = await db.get(
      'SELECT * FROM contact_logs WHERE id = ?',
      result.lastInsertRowid as never,
    );
    return c.json({ success: true, data: log }, 201);
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

// GET /api/sales/companies/:id/logs — 履歴一覧
app.get('/sales/companies/:id/logs', async (c) => {
  try {
    const db = getDb(c.env);
    await ensureTables(db);
    const id = c.req.param('id');
    const logs = await db.all(
      `SELECT * FROM contact_logs WHERE company_id = ? ORDER BY contacted_at DESC, id DESC`,
      id,
    );
    return c.json({ success: true, data: logs });
  } catch (err: unknown) {
    return c.json({ success: false, error: (err as Error).message }, 500);
  }
});

export default app;
