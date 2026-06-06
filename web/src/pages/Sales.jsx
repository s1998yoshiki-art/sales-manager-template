import { useState, useEffect, useMemo } from 'react'

const API_BASE = import.meta.env.VITE_API_URL || ''

const STATUS_OPTIONS = [
  { key: '未着手', label: '未着手', color: '#94a3b8' },
  { key: '連絡中', label: '連絡中', color: '#3b82f6' },
  { key: '反応あり', label: '反応あり', color: '#8b5cf6' },
  { key: '商談中', label: '商談中', color: '#f59e0b' },
  { key: '受注', label: '受注', color: '#10b981' },
  { key: '失注', label: '失注', color: '#ef4444' },
]

const PRIORITY_OPTIONS = [
  { key: 'A', label: 'A', color: '#dc2626' },
  { key: 'B', label: 'B', color: '#f59e0b' },
  { key: 'C', label: 'C', color: '#94a3b8' },
]

// HP状況のチェックボックス候補（バックエンドの HP_ISSUE_OPTIONS と一致）
// バッジ表示用に短縮ラベル・絵文字も併記
const HP_ISSUE_OPTIONS = [
  { key: 'HPなし', label: 'HPなし', short: 'HPなし', icon: '🚫', color: '#dc2626' },
  { key: '明らかに古いデザイン', label: '明らかに古いデザイン', short: '古い', icon: '🕰️', color: '#f97316' },
  { key: 'スマホ最適化なし', label: 'スマホ最適化なし', short: 'スマホ非対応', icon: '📱', color: '#f59e0b' },
  { key: 'SSL未対応', label: 'SSL未対応（http://）', short: 'SSL未対応', icon: '🔓', color: '#dc2626' },
  { key: 'お問い合わせフォームなし', label: 'お問い合わせフォームなし', short: 'フォームなし', icon: '✉️', color: '#64748b' },
  { key: '表示速度遅い', label: '表示速度遅い', short: '遅い', icon: '🐢', color: '#f59e0b' },
  { key: '写真品質が低い', label: '写真品質が低い', short: '写真低品質', icon: '📷', color: '#64748b' },
  { key: '中間サービス依存', label: '中間サービス依存（食べログ・EPARK等）', short: '中間サービス依存', icon: '🔗', color: '#a855f7' },
  { key: 'ブログ・更新が止まっている', label: 'ブログ・更新が止まっている', short: '更新停止', icon: '⏸️', color: '#64748b' },
  { key: '予約システムなし', label: '予約システムなし', short: '予約なし', icon: '📅', color: '#64748b' },
]


// 営業進捗フラグ候補（バックエンドの PROGRESS_FLAG_OPTIONS と一致）
const PROGRESS_FLAG_OPTIONS = [
  { key: 'HP制作済み', label: 'HP制作済み', short: 'HP制作', icon: '🖥️', color: '#2563eb' },
  { key: 'LINE文面起案済み', label: 'LINE文面起案済み', short: 'LINE起案', icon: '💬', color: '#16a34a' },
  { key: 'DM文面準備済み', label: 'DM文面準備済み', short: 'DM準備', icon: '📝', color: '#64748b' },
  { key: 'LINE送信済み', label: 'LINE送信済み', short: 'LINE送信', icon: '✅', color: '#16a34a' },
  { key: 'メール送信済み', label: 'メール送信済み', short: 'メール送信', icon: '📧', color: '#0284c7' },
  { key: 'フォーム送信済み', label: 'フォーム送信済み', short: 'フォーム送信', icon: '📨', color: '#0f766e' },
  { key: '料金改定再送済み', label: '料金改定再送済み', short: '料金再送', icon: '💴', color: '#ca8a04' },
  { key: '再送不要確認済み', label: '再送不要確認済み', short: '再送不要', icon: '🛑', color: '#475569' },
  { key: 'IG DM送信済み', label: 'IG DM送信済み', short: 'IG送信', icon: '📩', color: '#c026d3' },
  { key: '反応あり', label: '反応あり', short: '反応あり', icon: '👀', color: '#8b5cf6' },
  { key: '商談化', label: '商談化', short: '商談化', icon: '🤝', color: '#f59e0b' },
  { key: '失注', label: '失注', short: '失注', icon: '⛔', color: '#ef4444' },
]

function parseOptionArray(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    try {
      const parsed = JSON.parse(v)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function parseHpIssues(v) {
  return parseOptionArray(v)
}

const PROGRESS_FLAG_ALIASES = {
  'HP問合せフォーム送信済み': 'フォーム送信済み',
  'お問い合わせフォーム送信済み': 'フォーム送信済み',
  '問合せフォーム送信済み': 'フォーム送信済み',
  'フォーム送信完了': 'フォーム送信済み',
}

function parseProgressFlags(v) {
  const allowed = new Set(PROGRESS_FLAG_OPTIONS.map((o) => o.key))
  return parseOptionArray(v)
    .map((x) => PROGRESS_FLAG_ALIASES[x] || x)
    .filter((x, idx, arr) => allowed.has(x) && arr.indexOf(x) === idx)
}

function hpIssueMeta(key) {
  return HP_ISSUE_OPTIONS.find((o) => o.key === key)
}

function progressFlagMeta(key) {
  return PROGRESS_FLAG_OPTIONS.find((o) => o.key === key)
}

function statusMeta(status) {
  return STATUS_OPTIONS.find(o => o.key === status) || STATUS_OPTIONS[0]
}
function priorityMeta(p) {
  return PRIORITY_OPTIONS.find(o => o.key === p) || { key: '-', label: '-', color: '#cbd5e1' }
}

function formatDate(s) {
  if (!s) return ''
  if (typeof s !== 'string') return ''
  return s.length > 10 ? s.slice(0, 10) : s
}
function formatYen(n) {
  if (n === null || n === undefined || n === '') return ''
  const num = Number(n)
  if (!Number.isFinite(num)) return ''
  return `¥${num.toLocaleString()}`
}

export default function Sales() {
  const [companies, setCompanies] = useState([])
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filterPriority, setFilterPriority] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterIndustry, setFilterIndustry] = useState('all')
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('priority')
  const [selected, setSelected] = useState(null)
  const [toast, setToast] = useState(null)
  const [showImport, setShowImport] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  useEffect(() => {
    loadAll()
  }, [])

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 2200)
  }

  async function loadAll() {
    setLoading(true)
    await Promise.all([loadCompanies(), loadDashboard()])
    setLoading(false)
  }

  async function loadCompanies() {
    try {
      const params = new URLSearchParams()
      if (order) params.set('order', order)
      const res = await fetch(`${API_BASE}/api/sales/companies?${params.toString()}`)
      const data = await res.json()
      if (data.success) setCompanies(data.data)
    } catch (err) {
      console.error('一覧取得エラー:', err)
    }
  }

  async function loadDashboard() {
    try {
      const res = await fetch(`${API_BASE}/api/sales/dashboard`)
      const data = await res.json()
      if (data.success) setDashboard(data.data)
    } catch (err) {
      console.error('ダッシュボード取得エラー:', err)
    }
  }

  async function handleSave(id, payload) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/companies/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        setCompanies(prev => prev.map(c => (c.id === id ? data.data : c)))
        if (selected?.id === id) setSelected({ ...selected, ...data.data })
        loadDashboard()
        showToast('保存しました')
        return true
      } else {
        showToast(data.error || 'エラー')
        return false
      }
    } catch (err) {
      showToast('通信エラー')
      return false
    }
  }

  async function handleCreate(payload) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/companies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        setShowCreate(false)
        await loadAll()
        showToast('登録しました')
        if (data.data?.id) openDetail(data.data.id)
        return true
      }
      showToast(data.error || 'エラー')
      return false
    } catch (err) {
      showToast('通信エラー')
      return false
    }
  }

  async function handleDelete(id) {
    if (!confirm('この営業先を削除します。接触履歴も削除されます。')) return
    try {
      const res = await fetch(`${API_BASE}/api/sales/companies/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        setCompanies(prev => prev.filter(c => c.id !== id))
        setSelected(null)
        loadDashboard()
        showToast('削除しました')
      } else {
        showToast(data.error || 'エラー')
      }
    } catch (err) {
      showToast('通信エラー')
    }
  }

  async function handleAddLog(companyId, payload) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/companies/${companyId}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        // 詳細を再取得
        const det = await fetch(`${API_BASE}/api/sales/companies/${companyId}`).then(r => r.json())
        if (det.success) setSelected(det.data)
        loadCompanies()
        loadDashboard()
        showToast('履歴を追加しました')
        return true
      } else {
        showToast(data.error || 'エラー')
        return false
      }
    } catch (err) {
      showToast('通信エラー')
      return false
    }
  }

  async function openDetail(id) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/companies/${id}`)
      const data = await res.json()
      if (data.success) setSelected(data.data)
    } catch (err) {
      showToast('通信エラー')
    }
  }

  // ソート変更時にAPI再呼び出し
  useEffect(() => {
    loadCompanies()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order])

  const industries = useMemo(() => {
    const set = new Set(companies.map(c => c.industry).filter(Boolean))
    return Array.from(set).sort()
  }, [companies])

  const filtered = useMemo(() => {
    return companies.filter(c => {
      if (filterPriority !== 'all' && c.priority !== filterPriority) return false
      if (filterStatus !== 'all' && c.status !== filterStatus) return false
      if (filterIndustry !== 'all' && c.industry !== filterIndustry) return false
      if (search) {
        const q = search.toLowerCase()
        const hay = [c.name, c.industry, c.area, c.memo, c.person_name].filter(Boolean).join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [companies, filterPriority, filterStatus, filterIndustry, search])

  const counts = useMemo(() => {
    const o = { all: companies.length }
    for (const opt of PRIORITY_OPTIONS) {
      o[`p_${opt.key}`] = companies.filter(c => c.priority === opt.key).length
    }
    for (const opt of STATUS_OPTIONS) {
      o[`s_${opt.key}`] = companies.filter(c => c.status === opt.key).length
    }
    return o
  }, [companies])

  return (
    <div className="sl-container">
      <div className="sl-header">
        <h2 className="sl-title">営業管理</h2>
        <div className="sl-header-actions">
          <button className="sl-btn-primary" onClick={() => setShowCreate(true)}>＋ 新規登録</button>
          <button className="sl-btn-secondary" onClick={() => setShowImport(true)}>📥 CSV取込</button>
          <a className="sl-btn-secondary" href={`${API_BASE}/api/sales/export`}>📤 CSV書出</a>
          <button className="sl-btn-secondary" onClick={loadAll}>↻ 更新</button>
        </div>
      </div>

      {/* ダッシュボードカード4枚 */}
      <div className="sl-dashboard">
        <DashCard
          label="A判定 残数"
          value={dashboard?.a_remaining ?? '-'}
          accent="#dc2626"
          sub="優先A・未決着"
        />
        <DashCard
          label="今月の接触"
          value={dashboard?.monthly_contacts ?? '-'}
          accent="#3b82f6"
          sub="接触履歴件数"
        />
        <DashCard
          label="今月の成約"
          value={dashboard?.monthly_deals ?? '-'}
          accent="#10b981"
          sub={dashboard?.monthly_deal_amount ? formatYen(dashboard.monthly_deal_amount) : '受注金額'}
        />
        <DashCard
          label="受注金額合計"
          value={dashboard?.total_deal_amount ? formatYen(dashboard.total_deal_amount) : '未受注'}
          accent="#14b8a6"
          sub="受注ステータスのみ"
        />
        <DashCard
          label="成約率"
          value={dashboard ? `${dashboard.win_rate}%` : '-'}
          accent="#8b5cf6"
          sub="受注/(受注+失注)"
        />
        <DashCard
          label="月次継続収益（MRR）"
          value={dashboard ? formatYen(dashboard.mrr) : '-'}
          accent="#f59e0b"
          sub={dashboard?.mrr_customers ? `保守契約 ${dashboard.mrr_customers}社` : '保守契約なし'}
        />
      </div>

      {/* 検索 */}
      <div className="sl-search-row">
        <input
          type="search"
          className="sl-search"
          placeholder="🔍 会社名・業種・所在地で検索"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="sl-order" value={order} onChange={(e) => setOrder(e.target.value)}>
          <option value="priority">優先度順</option>
          <option value="next_date_asc">次回予定日順</option>
          <option value="last_contact_desc">最終接触日順</option>
          <option value="created_desc">登録日順</option>
        </select>
      </div>

      {/* フィルタチップ：優先度 */}
      <div className="sl-filter">
        <span className="sl-filter-label">優先度:</span>
        <button
          className={`sl-chip ${filterPriority === 'all' ? 'sl-chip-active' : ''}`}
          onClick={() => setFilterPriority('all')}
        >
          全件 <span className="sl-chip-count">{counts.all}</span>
        </button>
        {PRIORITY_OPTIONS.map(opt => (
          <button
            key={opt.key}
            className={`sl-chip ${filterPriority === opt.key ? 'sl-chip-active' : ''}`}
            onClick={() => setFilterPriority(opt.key)}
            style={filterPriority === opt.key ? { background: opt.color, borderColor: opt.color } : {}}
          >
            {opt.label} <span className="sl-chip-count">{counts[`p_${opt.key}`] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* フィルタチップ：ステータス */}
      <div className="sl-filter">
        <span className="sl-filter-label">状態:</span>
        <button
          className={`sl-chip ${filterStatus === 'all' ? 'sl-chip-active' : ''}`}
          onClick={() => setFilterStatus('all')}
        >
          すべて
        </button>
        {STATUS_OPTIONS.map(opt => (
          <button
            key={opt.key}
            className={`sl-chip ${filterStatus === opt.key ? 'sl-chip-active' : ''}`}
            onClick={() => setFilterStatus(opt.key)}
            style={filterStatus === opt.key ? { background: opt.color, borderColor: opt.color } : {}}
          >
            {opt.label} <span className="sl-chip-count">{counts[`s_${opt.key}`] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* フィルタ：業種 */}
      {industries.length > 0 && (
        <div className="sl-filter">
          <span className="sl-filter-label">業種:</span>
          <button
            className={`sl-chip ${filterIndustry === 'all' ? 'sl-chip-active' : ''}`}
            onClick={() => setFilterIndustry('all')}
          >
            すべて
          </button>
          {industries.map(ind => (
            <button
              key={ind}
              className={`sl-chip ${filterIndustry === ind ? 'sl-chip-active' : ''}`}
              onClick={() => setFilterIndustry(ind)}
            >
              {ind}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="sl-loading">読み込み中...</div>
      ) : filtered.length === 0 ? (
        <div className="sl-empty">
          <p>該当する営業先がありません</p>
          {companies.length === 0 && (
            <div className="sl-empty-actions">
              <button className="sl-btn-primary" onClick={() => setShowCreate(true)}>
                1件目を登録
              </button>
              <button className="sl-btn-secondary" onClick={() => setShowImport(true)}>
                CSV取込
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="sl-list">
          {filtered.map(c => (
            <CompanyRow key={c.id} company={c} onClick={() => openDetail(c.id)} />
          ))}
        </div>
      )}

      {selected && (
        <CompanyDetail
          company={selected}
          onClose={() => setSelected(null)}
          onSave={(payload) => handleSave(selected.id, payload)}
          onDelete={() => handleDelete(selected.id)}
          onAddLog={(payload) => handleAddLog(selected.id, payload)}
        />
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onDone={(result) => {
            setShowImport(false)
            showToast(`${result.inserted}件追加 / ${result.skipped}件スキップ`)
            loadAll()
          }}
          showToast={showToast}
        />
      )}

      {showCreate && (
        <CreateCompanyModal
          onClose={() => setShowCreate(false)}
          onCreate={handleCreate}
        />
      )}

      {toast && <div className="sl-toast">{toast}</div>}

      <style>{`
        .sl-container { padding: 20px 16px 80px; max-width: 1100px; margin: 0 auto; }
        .sl-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; gap: 8px; flex-wrap: wrap; }
        .sl-title { font-size: 20px; font-weight: 700; margin: 0; color: var(--text-primary, #0f172a); }
        .sl-header-actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .sl-btn-secondary { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; color: #64748b; font-size: 12px; font-weight: 500; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }
        .sl-btn-secondary:hover { border-color: var(--accent, #2563eb); color: var(--accent, #2563eb); }
        .sl-btn-primary { padding: 8px 16px; border-radius: 8px; border: none; background: var(--accent, #2563eb); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
        .sl-btn-primary:hover { opacity: 0.9; }

        .sl-dashboard { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 18px; }
        .sl-card { background: #fff; border: 1px solid var(--border, #e2e8f0); border-radius: 12px; padding: 14px 16px; position: relative; overflow: hidden; }
        .sl-card-accent { position: absolute; top: 0; left: 0; right: 0; height: 3px; }
        .sl-card-label { font-size: 11px; color: var(--text-secondary, #64748b); margin-bottom: 6px; }
        .sl-card-value { font-size: 28px; font-weight: 700; color: var(--text-primary, #0f172a); line-height: 1.1; }
        .sl-card-sub { font-size: 11px; color: #94a3b8; margin-top: 4px; }

        .sl-search-row { display: flex; gap: 8px; margin-bottom: 12px; }
        .sl-search { flex: 1; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; font-size: 13px; }
        .sl-search:focus { outline: none; border-color: var(--accent, #2563eb); }
        .sl-order { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; font-size: 13px; cursor: pointer; }

        .sl-filter { display: flex; gap: 6px; margin-bottom: 8px; overflow-x: auto; scrollbar-width: none; padding: 2px 0; align-items: center; }
        .sl-filter::-webkit-scrollbar { display: none; }
        .sl-filter-label { font-size: 11px; color: var(--text-secondary, #64748b); margin-right: 4px; flex-shrink: 0; }
        .sl-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px; border-radius: 999px; border: 1px solid var(--border, #e2e8f0); background: #fff; color: var(--text-secondary, #64748b); font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
        .sl-chip:hover { border-color: var(--accent, #2563eb); }
        .sl-chip-active { background: var(--accent, #2563eb); color: #fff; border-color: var(--accent, #2563eb); }
        .sl-chip-count { background: rgba(255,255,255,0.25); padding: 0 6px; border-radius: 999px; font-size: 10px; font-weight: 600; min-width: 16px; text-align: center; }
        .sl-chip:not(.sl-chip-active) .sl-chip-count { background: #f1f5f9; color: #64748b; }

        .sl-loading, .sl-empty { text-align: center; padding: 40px 16px; color: var(--text-secondary, #64748b); }
        .sl-empty p { margin: 0 0 12px; }
        .sl-empty-actions { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }

        .sl-list { display: flex; flex-direction: column; background: #fff; border: 1px solid var(--border, #e2e8f0); border-radius: 12px; overflow: hidden; margin-top: 12px; }

        .sl-toast { position: fixed; bottom: 90px; left: 50%; transform: translateX(-50%); background: rgba(15,23,42,0.92); color: #fff; padding: 10px 18px; border-radius: 999px; font-size: 13px; z-index: 2000; }

        ${CompanyRow.styles}
        ${CompanyDetail.styles}
        ${CreateCompanyModal.styles}
        ${ImportModal.styles}
      `}</style>
    </div>
  )
}

function CreateCompanyModal({ onClose, onCreate }) {
  const [form, setForm] = useState({
    name: '',
    industry: '',
    area: '',
    priority: 'B',
    status: '未着手',
    contact_method: '',
    person_name: '',
    phone: '',
    email: '',
    sns: '',
    demo_url: '',
    next_action: '',
    next_date: '',
    memo: '',
    source: '',
    hp_issues: [],
    progress_flags: [],
  })
  const [busy, setBusy] = useState(false)

  function setF(key, val) {
    setForm(prev => ({ ...prev, [key]: val }))
  }

  function toggleOption(field, key) {
    setForm(prev => {
      const current = Array.isArray(prev[field]) ? prev[field] : []
      const next = current.includes(key)
        ? current.filter((k) => k !== key)
        : [...current, key]
      return { ...prev, [field]: next }
    })
  }

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) {
      alert('会社名を入力してください')
      return
    }
    setBusy(true)
    const payload = {
      ...form,
      priority: form.priority || null,
      status: form.status || '未着手',
      next_date: form.next_date || null,
    }
    const ok = await onCreate(payload)
    if (!ok) setBusy(false)
  }

  return (
    <div className="sl-modal-overlay" onClick={onClose}>
      <form className="sl-modal sl-modal-create" onClick={e => e.stopPropagation()} onSubmit={submit}>
        <div className="sl-modal-head">
          <h3 className="sl-modal-title">営業先を登録</h3>
          <button type="button" className="sl-close" onClick={onClose} aria-label="閉じる">×</button>
        </div>
        <div className="sl-modal-body">
          <div className="sl-form">
            <Field label="会社名" required>
              <input className="sl-input" value={form.name} onChange={(e) => setF('name', e.target.value)} autoFocus />
            </Field>
            <div className="sl-row2">
              <Field label="業種">
                <input className="sl-input" value={form.industry} onChange={(e) => setF('industry', e.target.value)} />
              </Field>
              <Field label="所在地">
                <input className="sl-input" value={form.area} onChange={(e) => setF('area', e.target.value)} />
              </Field>
            </div>
            <div className="sl-row2">
              <Field label="優先度">
                <select className="sl-input" value={form.priority} onChange={(e) => setF('priority', e.target.value)}>
                  <option value="">-</option>
                  <option value="A">A（本命）</option>
                  <option value="B">B（候補）</option>
                  <option value="C">C（情報のみ）</option>
                </select>
              </Field>
              <Field label="ステータス">
                <select className="sl-input" value={form.status} onChange={(e) => setF('status', e.target.value)}>
                  {STATUS_OPTIONS.map(o => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="HP状況（複数選択可）">
              <div className="sl-issue-grid">
                {HP_ISSUE_OPTIONS.map((opt) => {
                  const checked = form.hp_issues.includes(opt.key)
                  return (
                    <label key={opt.key} className={`sl-issue-check ${checked ? 'sl-issue-check-on' : ''}`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleOption('hp_issues', opt.key)} />
                      <span className="sl-issue-icon">{opt.icon}</span>
                      <span className="sl-issue-label">{opt.label}</span>
                    </label>
                  )
                })}
              </div>
            </Field>
            <div className="sl-row2">
              <Field label="連絡手段">
                <input className="sl-input" value={form.contact_method} onChange={(e) => setF('contact_method', e.target.value)} />
              </Field>
              <Field label="担当者名">
                <input className="sl-input" value={form.person_name} onChange={(e) => setF('person_name', e.target.value)} />
              </Field>
            </div>
            <div className="sl-row2">
              <Field label="電話">
                <input className="sl-input" value={form.phone} onChange={(e) => setF('phone', e.target.value)} />
              </Field>
              <Field label="メール">
                <input className="sl-input" type="email" value={form.email} onChange={(e) => setF('email', e.target.value)} />
              </Field>
            </div>
            <Field label="SNS等">
              <input className="sl-input" value={form.sns} onChange={(e) => setF('sns', e.target.value)} />
            </Field>
            <Field label="デモサイトURL">
              <input className="sl-input" value={form.demo_url} onChange={(e) => setF('demo_url', e.target.value)} />
            </Field>
            <div className="sl-row2">
              <Field label="次回予定日">
                <input className="sl-input" type="date" value={form.next_date} onChange={(e) => setF('next_date', e.target.value)} />
              </Field>
              <Field label="次回アクション">
                <input className="sl-input" value={form.next_action} onChange={(e) => setF('next_action', e.target.value)} />
              </Field>
            </div>
            <Field label="メモ・備考">
              <textarea className="sl-input sl-textarea" rows="3" value={form.memo} onChange={(e) => setF('memo', e.target.value)} />
            </Field>
            <Field label="出典">
              <input className="sl-input" value={form.source} onChange={(e) => setF('source', e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="sl-modal-actions">
          <button type="submit" className="sl-btn-primary" disabled={busy}>{busy ? '登録中...' : '登録'}</button>
          <button type="button" className="sl-btn-secondary" onClick={onClose}>キャンセル</button>
        </div>
      </form>
    </div>
  )
}

CreateCompanyModal.styles = `
  .sl-modal-create { max-width: 720px; }
`

function DashCard({ label, value, accent, sub }) {
  return (
    <div className="sl-card">
      <div className="sl-card-accent" style={{ background: accent }} />
      <div className="sl-card-label">{label}</div>
      <div className="sl-card-value">{value}</div>
      <div className="sl-card-sub">{sub}</div>
    </div>
  )
}

function CompanyRow({ company, onClick }) {
  const sm = statusMeta(company.status)
  const pm = priorityMeta(company.priority)
  const issues = parseHpIssues(company.hp_issues)
  const progressFlags = parseProgressFlags(company.progress_flags)
  // 一覧では代表3件まで表示
  const displayIssues = issues.slice(0, 3).map(hpIssueMeta).filter(Boolean)
  const remainingIssueCount = issues.length - displayIssues.length
  const displayProgressFlags = progressFlags.slice(0, 4).map(progressFlagMeta).filter(Boolean)
  const remainingProgressFlagCount = progressFlags.length - displayProgressFlags.length
  return (
    <button className="sl-row" onClick={onClick}>
      <span className="sl-priority" style={{ background: pm.color }}>{pm.label}</span>
      <div className="sl-row-main">
        <div className="sl-row-line1">
          <span className="sl-row-name">{company.name}</span>
          {company.industry && <span className="sl-row-tag">{company.industry}</span>}
          {company.area && <span className="sl-row-area">{company.area}</span>}
        </div>
        <div className="sl-row-line2">
          <span className="sl-status" style={{ background: sm.color }}>{sm.label}</span>
          {company.next_date && <span className="sl-row-next">📅 {formatDate(company.next_date)}</span>}
          {company.next_action && <span className="sl-row-action">→ {company.next_action}</span>}
          {company.deal_amount && <span className="sl-row-amount">{formatYen(company.deal_amount)}</span>}
        </div>
        {(displayIssues.length > 0 || displayProgressFlags.length > 0) && (
          <div className="sl-row-issues">
            {displayIssues.map((iss) => (
              <span key={iss.key} className="sl-issue-badge" style={{ borderColor: iss.color, color: iss.color }}>
                {iss.icon} {iss.short}
              </span>
            ))}
            {remainingIssueCount > 0 && (
              <span className="sl-issue-badge sl-issue-more">HP+{remainingIssueCount}</span>
            )}
            {displayProgressFlags.map((flag) => (
              <span key={flag.key} className="sl-issue-badge sl-progress-badge" style={{ borderColor: flag.color, color: flag.color }}>
                {flag.icon} {flag.short}
              </span>
            ))}
            {remainingProgressFlagCount > 0 && (
              <span className="sl-issue-badge sl-issue-more">進捗+{remainingProgressFlagCount}</span>
            )}
          </div>
        )}
      </div>
    </button>
  )
}
CompanyRow.styles = `
  .sl-row { display: flex; align-items: stretch; width: 100%; gap: 12px; padding: 10px 14px; background: #fff; border: none; border-bottom: 1px solid var(--border, #e2e8f0); text-align: left; cursor: pointer; }
  .sl-row:last-child { border-bottom: none; }
  .sl-row:hover { background: #f8fafc; }
  .sl-priority { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 8px; color: #fff; font-size: 13px; font-weight: 700; flex-shrink: 0; }
  .sl-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .sl-row-line1 { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .sl-row-name { font-size: 14px; font-weight: 600; color: var(--text-primary, #0f172a); }
  .sl-row-tag { font-size: 11px; color: #64748b; background: #f1f5f9; padding: 1px 7px; border-radius: 999px; }
  .sl-row-area { font-size: 11px; color: #94a3b8; }
  .sl-row-line2 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: #64748b; }
  .sl-status { display: inline-block; color: #fff; font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px; }
  .sl-row-next { font-size: 11px; color: #475569; }
  .sl-row-action { color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }
  .sl-row-amount { font-weight: 600; color: #10b981; }
  .sl-row-issues { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 2px; }
  .sl-issue-badge { display: inline-flex; align-items: center; gap: 2px; font-size: 10px; padding: 1px 6px; border-radius: 6px; border: 1px solid #e2e8f0; background: #fff; font-weight: 500; line-height: 1.4; }
  .sl-issue-more { color: #94a3b8; border-color: #cbd5e1; }
  .sl-progress-badge { background: #f8fafc; }
`

function CompanyDetail({ company, onClose, onSave, onDelete, onAddLog }) {
  const [form, setForm] = useState({
    name: company.name || '',
    industry: company.industry || '',
    area: company.area || '',
    gmap_rating: company.gmap_rating ?? '',
    review_count: company.review_count || '',
    hp_status: company.hp_status || '',
    hp_issues: parseHpIssues(company.hp_issues),
    progress_flags: parseProgressFlags(company.progress_flags),
    contact_method: company.contact_method || '',
    priority: company.priority || '',
    status: company.status || '未着手',
    person_name: company.person_name || '',
    phone: company.phone || '',
    email: company.email || '',
    sns: company.sns || '',
    demo_url: company.demo_url || '',
    last_contact_date: company.last_contact_date || '',
    last_contact_method: company.last_contact_method || '',
    next_action: company.next_action || '',
    next_date: company.next_date || '',
    deal_amount: company.deal_amount ?? '',
    memo: company.memo || '',
    source: company.source || '',
    unknown_27th_column: company.unknown_27th_column || '',
    maintenance_plan: company.maintenance_plan || '',
    maintenance_monthly_fee: company.maintenance_monthly_fee ?? '',
    maintenance_started_at: company.maintenance_started_at || '',
  })
  const [logForm, setLogForm] = useState({
    contacted_at: new Date().toISOString().slice(0, 16),
    method: '電話',
    summary: '',
    outcome: '',
    next_action: '',
  })
  const [tab, setTab] = useState('detail')

  function setF(key, val) {
    setForm(prev => ({ ...prev, [key]: val }))
  }

  function toggleOption(field, key) {
    setForm(prev => {
      const current = Array.isArray(prev[field]) ? prev[field] : []
      const next = current.includes(key)
        ? current.filter((k) => k !== key)
        : [...current, key]
      return { ...prev, [field]: next }
    })
  }

  function toggleIssue(key) {
    toggleOption('hp_issues', key)
  }

  function toggleProgressFlag(key) {
    toggleOption('progress_flags', key)
  }

  async function save() {
    const payload = { ...form }
    // 数値変換
    payload.gmap_rating = payload.gmap_rating === '' ? null : Number(payload.gmap_rating)
    payload.deal_amount = payload.deal_amount === '' ? null : Number(payload.deal_amount)
    payload.maintenance_monthly_fee = payload.maintenance_monthly_fee === '' ? null : Number(payload.maintenance_monthly_fee)
    payload.maintenance_plan = payload.maintenance_plan === '' ? null : payload.maintenance_plan
    payload.maintenance_started_at = payload.maintenance_started_at === '' ? null : payload.maintenance_started_at
    // JSON 配列カラムは配列（空配列も含めてそのまま送信）
    payload.hp_issues = Array.isArray(form.hp_issues) ? form.hp_issues : []
    payload.progress_flags = Array.isArray(form.progress_flags) ? form.progress_flags : []
    // 空文字はそのまま送る（COALESCEで上書きされない＝空文字も保存可能とする）
    await onSave(payload)
  }

  async function addLog(e) {
    e.preventDefault()
    if (!logForm.contacted_at) {
      alert('接触日時を入力してください')
      return
    }
    const ok = await onAddLog({
      contacted_at: logForm.contacted_at.replace('T', ' '),
      method: logForm.method,
      summary: logForm.summary,
      outcome: logForm.outcome,
      next_action: logForm.next_action,
    })
    if (ok) {
      setLogForm({
        contacted_at: new Date().toISOString().slice(0, 16),
        method: '電話',
        summary: '',
        outcome: '',
        next_action: '',
      })
    }
  }

  const logs = company.logs || []

  return (
    <div className="sl-modal-overlay" onClick={onClose}>
      <div className="sl-modal" onClick={e => e.stopPropagation()}>
        <div className="sl-modal-head">
          <h3 className="sl-modal-title">{company.name}</h3>
          <button className="sl-close" onClick={onClose} aria-label="閉じる">×</button>
        </div>

        <div className="sl-tabs">
          <button className={`sl-tab ${tab === 'detail' ? 'sl-tab-active' : ''}`} onClick={() => setTab('detail')}>詳細・編集</button>
          <button className={`sl-tab ${tab === 'log' ? 'sl-tab-active' : ''}`} onClick={() => setTab('log')}>
            接触履歴 {logs.length > 0 && <span className="sl-tab-count">{logs.length}</span>}
          </button>
        </div>

        <div className="sl-modal-body">
          {tab === 'detail' && (
            <div className="sl-form">
              <Field label="会社名" required>
                <input className="sl-input" value={form.name} onChange={(e) => setF('name', e.target.value)} />
              </Field>
              <div className="sl-row2">
                <Field label="業種">
                  <input className="sl-input" value={form.industry} onChange={(e) => setF('industry', e.target.value)} />
                </Field>
                <Field label="所在地">
                  <input className="sl-input" value={form.area} onChange={(e) => setF('area', e.target.value)} />
                </Field>
              </div>
              <div className="sl-row2">
                <Field label="優先度">
                  <select className="sl-input" value={form.priority} onChange={(e) => setF('priority', e.target.value)}>
                    <option value="">-</option>
                    <option value="A">A（本命）</option>
                    <option value="B">B（候補）</option>
                    <option value="C">C（情報のみ）</option>
                  </select>
                </Field>
                <Field label="ステータス">
                  <select className="sl-input" value={form.status} onChange={(e) => setF('status', e.target.value)}>
                    {STATUS_OPTIONS.map(o => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="営業進捗フラグ（複数選択可）">
                <div className="sl-issue-grid">
                  {PROGRESS_FLAG_OPTIONS.map((opt) => {
                    const checked = Array.isArray(form.progress_flags) && form.progress_flags.includes(opt.key)
                    return (
                      <label key={opt.key} className={`sl-issue-check ${checked ? 'sl-issue-check-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProgressFlag(opt.key)}
                        />
                        <span className="sl-issue-icon">{opt.icon}</span>
                        <span className="sl-issue-label">{opt.label}</span>
                      </label>
                    )
                  })}
                </div>
              </Field>
              <div className="sl-row2">
                <Field label="GMap評価">
                  <input className="sl-input" type="number" step="0.1" value={form.gmap_rating} onChange={(e) => setF('gmap_rating', e.target.value)} />
                </Field>
                <Field label="口コミ件数">
                  <input className="sl-input" value={form.review_count} onChange={(e) => setF('review_count', e.target.value)} />
                </Field>
              </div>
              <Field label="HP状況（複数選択可）">
                <div className="sl-issue-grid">
                  {HP_ISSUE_OPTIONS.map((opt) => {
                    const checked = Array.isArray(form.hp_issues) && form.hp_issues.includes(opt.key)
                    return (
                      <label key={opt.key} className={`sl-issue-check ${checked ? 'sl-issue-check-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIssue(opt.key)}
                        />
                        <span className="sl-issue-icon">{opt.icon}</span>
                        <span className="sl-issue-label">{opt.label}</span>
                      </label>
                    )
                  })}
                </div>
              </Field>
              <Field label="HP補足メモ（自由記述）">
                <input
                  className="sl-input"
                  value={form.hp_status}
                  onChange={(e) => setF('hp_status', e.target.value)}
                  placeholder="例：Wix無料テンプレ使用 / URL: example.com 等"
                />
              </Field>
              <Field label="連絡手段">
                <input className="sl-input" value={form.contact_method} onChange={(e) => setF('contact_method', e.target.value)} />
              </Field>
              <Field label="未分類カラム">
                <input
                  className="sl-input"
                  value={form.unknown_27th_column}
                  onChange={(e) => setF('unknown_27th_column', e.target.value)}
                  placeholder="本番27番目カラムの内容（要確認）"
                />
              </Field>
              <div className="sl-row2">
                <Field label="担当者名">
                  <input className="sl-input" value={form.person_name} onChange={(e) => setF('person_name', e.target.value)} />
                </Field>
                <Field label="電話">
                  <input className="sl-input" value={form.phone} onChange={(e) => setF('phone', e.target.value)} />
                </Field>
              </div>
              <div className="sl-row2">
                <Field label="メール">
                  <input className="sl-input" type="email" value={form.email} onChange={(e) => setF('email', e.target.value)} />
                </Field>
                <Field label="SNS等">
                  <input className="sl-input" value={form.sns} onChange={(e) => setF('sns', e.target.value)} />
                </Field>
              </div>
              <Field label="デモサイトURL">
                <input className="sl-input" value={form.demo_url} onChange={(e) => setF('demo_url', e.target.value)} />
              </Field>
              <div className="sl-row2">
                <Field label="最終接触日">
                  <input className="sl-input" type="date" value={form.last_contact_date || ''} onChange={(e) => setF('last_contact_date', e.target.value)} />
                </Field>
                <Field label="最終接触方法">
                  <input className="sl-input" value={form.last_contact_method} onChange={(e) => setF('last_contact_method', e.target.value)} />
                </Field>
              </div>
              <div className="sl-row2">
                <Field label="次回予定日">
                  <input className="sl-input" type="date" value={form.next_date || ''} onChange={(e) => setF('next_date', e.target.value)} />
                </Field>
                <Field label="受注金額(円)">
                  <input className="sl-input" type="number" value={form.deal_amount} onChange={(e) => setF('deal_amount', e.target.value)} />
                </Field>
              </div>
              <Field label="次回アクション">
                <input className="sl-input" value={form.next_action} onChange={(e) => setF('next_action', e.target.value)} />
              </Field>
              <Field label="メモ・備考">
                <textarea className="sl-input sl-textarea" rows="3" value={form.memo} onChange={(e) => setF('memo', e.target.value)} />
              </Field>
              <Field label="出典">
                <input className="sl-input" value={form.source} onChange={(e) => setF('source', e.target.value)} />
              </Field>

              <div className="sl-section-divider">🔧 保守契約（月額継続収益）</div>
              <div className="sl-row2">
                <Field label="保守プラン">
                  <select className="sl-input" value={form.maintenance_plan} onChange={(e) => setF('maintenance_plan', e.target.value)}>
                    <option value="">なし</option>
                    <option value="none">なし（契約なし）</option>
                    <option value="light">ライト（3,000〜5,000円）</option>
                    <option value="standard">スタンダード（8,000〜12,000円）</option>
                    <option value="premium">プレミアム（15,000〜25,000円）</option>
                    <option value="custom">カスタム</option>
                  </select>
                </Field>
                <Field label="月額保守料(円)">
                  <input className="sl-input" type="number" value={form.maintenance_monthly_fee} onChange={(e) => setF('maintenance_monthly_fee', e.target.value)} placeholder="例: 5500" />
                </Field>
              </div>
              <Field label="保守開始日">
                <input className="sl-input" type="date" value={form.maintenance_started_at || ''} onChange={(e) => setF('maintenance_started_at', e.target.value)} />
              </Field>
            </div>
          )}

          {tab === 'log' && (
            <div className="sl-log-section">
              <form className="sl-log-form" onSubmit={addLog}>
                <div className="sl-log-form-title">接触履歴を追加</div>
                <div className="sl-row2">
                  <Field label="接触日時">
                    <input className="sl-input" type="datetime-local" value={logForm.contacted_at} onChange={(e) => setLogForm(p => ({ ...p, contacted_at: e.target.value }))} required />
                  </Field>
                  <Field label="方法">
                    <select className="sl-input" value={logForm.method} onChange={(e) => setLogForm(p => ({ ...p, method: e.target.value }))}>
                      <option value="電話">電話</option>
                      <option value="メール">メール</option>
                      <option value="フォーム">フォーム</option>
                      <option value="インスタDM">インスタDM</option>
                      <option value="LINE">LINE</option>
                      <option value="対面">対面</option>
                      <option value="その他">その他</option>
                    </select>
                  </Field>
                </div>
                <Field label="内容サマリ">
                  <input className="sl-input" value={logForm.summary} onChange={(e) => setLogForm(p => ({ ...p, summary: e.target.value }))} placeholder="例：担当者不在、再連絡を依頼" />
                </Field>
                <Field label="結果・反応">
                  <input className="sl-input" value={logForm.outcome} onChange={(e) => setLogForm(p => ({ ...p, outcome: e.target.value }))} placeholder="例：前向き／検討中／拒否" />
                </Field>
                <Field label="次回アクション">
                  <input className="sl-input" value={logForm.next_action} onChange={(e) => setLogForm(p => ({ ...p, next_action: e.target.value }))} placeholder="例：来週再電話" />
                </Field>
                <button type="submit" className="sl-btn-primary">履歴を追加</button>
              </form>

              <div className="sl-log-list">
                <div className="sl-log-list-title">過去の接触履歴 ({logs.length}件)</div>
                {logs.length === 0 ? (
                  <div className="sl-log-empty">まだ履歴はありません</div>
                ) : (
                  logs.map(l => (
                    <div key={l.id} className="sl-log-item">
                      <div className="sl-log-item-head">
                        <span className="sl-log-time">{l.contacted_at}</span>
                        {l.method && <span className="sl-log-method">{l.method}</span>}
                      </div>
                      {l.summary && <div className="sl-log-text">{l.summary}</div>}
                      {l.outcome && <div className="sl-log-outcome">→ {l.outcome}</div>}
                      {l.next_action && <div className="sl-log-next">📌 次：{l.next_action}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="sl-modal-actions">
          {tab === 'detail' && (
            <button className="sl-btn-primary" onClick={save}>💾 保存</button>
          )}
          <button className="sl-btn-danger" onClick={onDelete}>削除</button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children, required }) {
  return (
    <label className="sl-field">
      <span className="sl-field-label">
        {label}{required && <span className="sl-required">*</span>}
      </span>
      {children}
    </label>
  )
}

CompanyDetail.styles = `
  .sl-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 1000; }
  .sl-modal { background: #fff; border-radius: 16px; width: 100%; max-width: 720px; max-height: 92vh; display: flex; flex-direction: column; overflow: hidden; }
  .sl-modal-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-bottom: 1px solid var(--border, #e2e8f0); }
  .sl-modal-title { margin: 0; font-size: 16px; font-weight: 700; color: var(--text-primary, #0f172a); }
  .sl-close { background: none; border: none; font-size: 24px; color: #64748b; cursor: pointer; padding: 0; width: 28px; height: 28px; line-height: 1; }

  .sl-tabs { display: flex; border-bottom: 1px solid var(--border, #e2e8f0); padding: 0 16px; gap: 4px; }
  .sl-tab { background: none; border: none; padding: 10px 14px; font-size: 13px; color: #64748b; cursor: pointer; border-bottom: 2px solid transparent; font-weight: 500; }
  .sl-tab-active { color: var(--accent, #2563eb); border-bottom-color: var(--accent, #2563eb); }
  .sl-tab-count { background: var(--accent, #2563eb); color: #fff; padding: 0 6px; border-radius: 999px; font-size: 10px; margin-left: 4px; }

  .sl-modal-body { padding: 16px; overflow-y: auto; flex: 1; }
  .sl-form { display: flex; flex-direction: column; gap: 12px; }
  .sl-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 540px) { .sl-row2 { grid-template-columns: 1fr; } }
  .sl-section-divider { margin: 20px 0 10px; padding: 8px 12px; background: linear-gradient(90deg, #fef3c7 0%, #fde68a 100%); border-radius: 8px; font-size: 13px; font-weight: 700; color: #92400e; border-left: 4px solid #f59e0b; }
  .sl-field { display: flex; flex-direction: column; gap: 4px; }
  .sl-field-label { font-size: 11px; color: var(--text-secondary, #64748b); font-weight: 500; }
  .sl-required { color: #ef4444; margin-left: 2px; }
  .sl-input { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; font-size: 13px; color: var(--text-primary, #0f172a); width: 100%; box-sizing: border-box; }
  .sl-input:focus { outline: none; border-color: var(--accent, #2563eb); }
  .sl-textarea { font-family: inherit; resize: vertical; min-height: 60px; }

  .sl-log-section { display: flex; flex-direction: column; gap: 16px; }
  .sl-log-form { background: #f8fafc; border: 1px solid var(--border, #e2e8f0); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .sl-log-form-title { font-size: 13px; font-weight: 600; color: var(--text-primary, #0f172a); }
  .sl-log-list-title { font-size: 12px; color: var(--text-secondary, #64748b); margin-bottom: 8px; }
  .sl-log-empty { text-align: center; color: #94a3b8; padding: 20px; font-size: 13px; }
  .sl-log-list { display: flex; flex-direction: column; gap: 8px; }
  .sl-log-item { background: #fff; border: 1px solid var(--border, #e2e8f0); border-radius: 8px; padding: 10px 12px; }
  .sl-log-item-head { display: flex; gap: 8px; margin-bottom: 4px; align-items: baseline; }
  .sl-log-time { font-size: 11px; color: #64748b; font-family: ui-monospace, monospace; }
  .sl-log-method { font-size: 10px; background: #dbeafe; color: #1d4ed8; padding: 1px 7px; border-radius: 999px; font-weight: 600; }
  .sl-log-text { font-size: 13px; color: var(--text-primary, #0f172a); margin-top: 2px; }
  .sl-log-outcome { font-size: 12px; color: #475569; margin-top: 2px; }
  .sl-log-next { font-size: 12px; color: #2563eb; margin-top: 4px; }

  .sl-modal-actions { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border, #e2e8f0); flex-wrap: wrap; }
  .sl-btn-danger { padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; border: 1px solid #fecaca; background: #fff; color: #ef4444; margin-left: auto; }
  .sl-btn-danger:hover { background: #fef2f2; }

  .sl-issue-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  @media (max-width: 540px) { .sl-issue-grid { grid-template-columns: 1fr; } }
  .sl-issue-check { display: flex; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; cursor: pointer; font-size: 12px; color: var(--text-primary, #0f172a); }
  .sl-issue-check:hover { border-color: var(--accent, #2563eb); background: #f8fafc; }
  .sl-issue-check input { margin: 0; cursor: pointer; flex-shrink: 0; }
  .sl-issue-check-on { background: #eff6ff; border-color: #2563eb; color: #1d4ed8; font-weight: 600; }
  .sl-issue-icon { font-size: 14px; flex-shrink: 0; }
  .sl-issue-label { line-height: 1.3; }
`

function ImportModal({ onClose, onDone, showToast }) {
  const [csvText, setCsvText] = useState('')
  const [busy, setBusy] = useState(false)

  function parseCsv(text) {
    // BOM除去
    text = text.replace(/^\uFEFF/, '')
    const lines = text.split(/\r?\n/).filter(l => l.length > 0)
    if (lines.length < 2) return []
    // 簡易CSVパース（クォート対応）
    const splitLine = (line) => {
      const out = []
      let cur = ''
      let inQuote = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (inQuote) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
          else if (ch === '"') { inQuote = false }
          else { cur += ch }
        } else {
          if (ch === '"') { inQuote = true }
          else if (ch === ',') { out.push(cur); cur = '' }
          else { cur += ch }
        }
      }
      out.push(cur)
      return out
    }
    const headers = splitLine(lines[0]).map(h => h.trim())
    const rows = []
    for (let i = 1; i < lines.length; i++) {
      const cols = splitLine(lines[i])
      const row = {}
      headers.forEach((h, idx) => { row[h] = (cols[idx] ?? '').trim() })
      rows.push(row)
    }
    return rows
  }

  // CSV行 → API入力 にマッピング
  function mapRow(r) {
    return {
      name: r['会社名'] || r['企業名'] || r['店舗名'] || r['name'] || '',
      industry: r['業種カテゴリ'] || r['業種'] || r['industry'] || '',
      area: r['所在地'] || r['エリア'] || r['住所'] || r['area'] || '',
      gmap_rating: r['Google Map評価'] || r['gmap_rating'] || '',
      review_count: r['口コミ件数'] || r['review_count'] || '',
      hp_status: r['HP状況'] || r['HP補足メモ'] || r['HP状況メモ'] || r['hp_status'] || '',
      hp_issues: r['HP課題'] || r['HP状況タグ'] || r['hp_issues'] || '',
      progress_flags: r['進捗フラグ'] || r['営業進捗フラグ'] || r['progress_flags'] || '',
      contact_method: r['連絡手段'] || r['推奨連絡手段'] || r['contact_method'] || '',
      priority: r['狙い目'] || r['優先度'] || r['priority'] || '',
      status: r['営業ステータス'] || r['status'] || '',
      person_name: r['担当者名'] || r['代表者名'] || r['担当/代表者名'] || r['person_name'] || '',
      phone: r['電話番号'] || r['phone'] || '',
      email: r['メールアドレス'] || r['email'] || '',
      sns: r['インスタ/LINE等'] || r['sns'] || '',
      demo_url: r['デモサイトURL'] || r['demo_url'] || '',
      last_contact_date: r['最終接触日'] || r['last_contact_date'] || '',
      last_contact_method: r['最終接触方法'] || r['last_contact_method'] || '',
      next_action: r['次回アクション'] || r['next_action'] || '',
      next_date: r['次回予定日'] || r['next_date'] || '',
      deal_amount: r['受注金額'] || r['deal_amount'] || '',
      memo: r['メモ・備考'] || r['memo'] || '',
      source: r['出典'] || r['情報源'] || r['source'] || '',
      unknown_27th_column: r['未分類カラム'] || r['27番目カラム'] || r['27th_column'] || r['unknown_27th_column'] || '',
      maintenance_plan: r['保守プラン'] || r['保守契約プラン'] || r['maintenance_plan'] || '',
      maintenance_monthly_fee: r['月額保守料'] || r['月額保守'] || r['保守月額'] || r['maintenance_monthly_fee'] || '',
      maintenance_started_at: r['保守開始日'] || r['保守契約開始日'] || r['maintenance_started_at'] || '',
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setCsvText(text)
  }

  async function importNow() {
    if (!csvText.trim()) {
      alert('CSVを貼り付けるかファイルを選択してください')
      return
    }
    setBusy(true)
    try {
      const parsed = parseCsv(csvText)
      const rows = parsed.map(mapRow).filter(r => r.name)
      if (rows.length === 0) {
        alert('有効な行がありません（会社名が必要）')
        setBusy(false)
        return
      }
      const res = await fetch(`${API_BASE}/api/sales/import-csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      const data = await res.json()
      if (data.success) {
        onDone(data.data)
      } else {
        showToast(data.error || 'エラー')
      }
    } catch (err) {
      showToast('通信エラー: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sl-modal-overlay" onClick={onClose}>
      <div className="sl-modal sl-modal-import" onClick={e => e.stopPropagation()}>
        <div className="sl-modal-head">
          <h3 className="sl-modal-title">CSV取込</h3>
          <button className="sl-close" onClick={onClose}>×</button>
        </div>
        <div className="sl-modal-body">
          <div className="sl-import-hint">
            <p><strong>営業先リスト.csv</strong> を選択するか、CSVテキストを貼り付けてください。</p>
            <p style={{ fontSize: '11px', color: '#94a3b8' }}>※ 重複（会社名+所在地）は自動スキップされます</p>
          </div>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sl-import-file" />
          <textarea
            className="sl-input sl-textarea"
            rows="10"
            placeholder="ID,会社名,業種カテゴリ,所在地,..."
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
        </div>
        <div className="sl-modal-actions">
          <button className="sl-btn-primary" onClick={importNow} disabled={busy}>
            {busy ? '取込中...' : '取込実行'}
          </button>
        </div>
      </div>
    </div>
  )
}
ImportModal.styles = `
  .sl-modal-import { max-width: 600px; }
  .sl-import-hint { margin-bottom: 12px; }
  .sl-import-hint p { margin: 4px 0; font-size: 13px; color: var(--text-secondary, #64748b); }
  .sl-import-file { margin-bottom: 12px; }
`
