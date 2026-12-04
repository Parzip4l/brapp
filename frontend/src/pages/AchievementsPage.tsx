import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { BadgeIcon, formatMetricValue } from '../components/BadgeIcon';
import { Header } from '../components/Header';
import { ShareAchievementCard } from '../components/ShareAchievementCard';
import { ShareIcon } from '../components/ShareStoryModal';
import { api } from '../lib/api';
import { formatDay } from '../lib/routing';
import type { AchievementCategorySummary, AchievementItem, AchievementSummary, XpTransaction } from '../lib/types';

const numFmt = new Intl.NumberFormat('id-ID');

export function AchievementsPage({
  categoryCode,
  achievementCode,
}: {
  categoryCode?: string;
  achievementCode?: string;
}) {
  if (categoryCode) return <CategoryDetailView code={categoryCode} />;
  if (achievementCode) return <AchievementDetailView code={achievementCode} />;
  return <AchievementDashboard />;
}

function AchievementDashboard() {
  const { toast } = useApp();
  const [tab, setTab] = useState<'overview' | 'collection' | 'xp'>('overview');
  const [summary, setSummary] = useState<AchievementSummary | null>(null);
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked' | 'in_progress'>('all');
  const [catFilter, setCatFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [xpData, setXpData] = useState<{ transactions: XpTransaction[]; page: number; total_pages: number; total: number } | null>(null);
  const [xpPage, setXpPage] = useState(1);
  const [editingFeatured, setEditingFeatured] = useState(false);
  const [draftFeatured, setDraftFeatured] = useState<string[]>([]);
  const [savingFeatured, setSavingFeatured] = useState(false);
  const [shareItem, setShareItem] = useState<AchievementItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .achievementsSummary()
      .then((s) => {
        setSummary(s);
        setDraftFeatured(s.featured_codes);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (tab !== 'collection' && !editingFeatured) return;
    api
      .achievements({
        status: editingFeatured ? 'unlocked' : statusFilter,
        category: editingFeatured ? '' : catFilter,
        tier: editingFeatured ? '' : tierFilter,
      })
      .then((r) => setItems(r.achievements))
      .catch(() => {});
  }, [tab, statusFilter, catFilter, tierFilter, editingFeatured]);

  useEffect(() => {
    if (tab !== 'xp') return;
    api.xpHistory(xpPage, 20).then(setXpData).catch(() => {});
  }, [tab, xpPage]);

  async function saveFeatured() {
    setSavingFeatured(true);
    try {
      const updated = await api.updateFeaturedBadges(draftFeatured);
      setSummary(updated);
      setEditingFeatured(false);
      toast('Featured badges disimpan');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSavingFeatured(false);
    }
  }

  function toggleFeaturedCode(code: string) {
    setDraftFeatured((cur) => {
      if (cur.includes(code)) return cur.filter((c) => c !== code);
      if (cur.length >= 3) {
        toast('Maksimal 3 featured badges');
        return cur;
      }
      return [...cur, code];
    });
  }

  if (error && !summary) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/profil">Kembali ke profil</a>
      </div>
    );
  }
  if (!summary) return <div className="boot" aria-busy="true" />;

  const lv = summary.level;

  return (
    <div className="page">
      <Header />
      <main className="ach-shell">
        <a className="back-link" href="#/profil">Profil</a>

        <section className="ach-hero" aria-label="Level dan rank rider">
          <div className="ach-hero-top">
            <div>
              <span className="ach-rank-kicker">Global Rider Rank</span>
              <h1 className="ach-rank-title">{lv.rank_name}</h1>
              <p className="ach-rank-sub">Level {lv.level} / 50</p>
            </div>
            <div className="ach-xp-pill">
              <strong>{numFmt.format(lv.total_xp)} XP</strong>
              <span>
                {lv.next_level_xp !== null
                  ? `${numFmt.format(lv.xp_to_next)} XP ke Lv. ${lv.level + 1}`
                  : 'Level maksimal'}
              </span>
            </div>
          </div>

          <div className="ach-bar" role="progressbar" aria-valuenow={lv.progress_pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${lv.progress_pct}%` }} />
          </div>

          <div className="ach-hero-foot">
            <span><strong>{summary.unlocked_count}</strong> / {summary.total_count} badge terbuka ({summary.completion_pct.toFixed(1).replace('.', ',')}%)</span>
            <span>{summary.featured_badges.length} featured</span>
          </div>
        </section>

        <nav className="lobby-tabs" role="tablist" aria-label="Menu pencapaian">
          <button type="button" role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>
            Ringkasan
          </button>
          <button type="button" role="tab" aria-selected={tab === 'collection'} onClick={() => setTab('collection')}>
            Koleksi <span className="tab-count">{summary.unlocked_count}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'xp'} onClick={() => setTab('xp')}>
            Riwayat XP
          </button>
        </nav>

        {tab === 'overview' && (
          <div className="ach-stack">
            <section className="ach-card">
              <div className="ach-card-head">
                <h2>Featured badges</h2>
                {summary.unlocked_count > 0 && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    onClick={() => {
                      setDraftFeatured(summary.featured_codes);
                      setEditingFeatured((v) => !v);
                    }}
                  >
                    {editingFeatured ? 'Batal' : 'Atur (maks 3)'}
                  </button>
                )}
              </div>

              {editingFeatured ? (
                <div className="ach-featured-picker">
                  <p className="muted">Pilih hingga 3 badge yang sudah terbuka untuk ditampilkan di profilmu.</p>
                  <div className="badge-grid is-compact">
                    {items.filter((a) => a.unlocked).map((a) => {
                      const picked = draftFeatured.includes(a.code);
                      return (
                        <button
                          key={a.code}
                          type="button"
                          className={`badge-tile ${picked ? 'is-picked' : ''}`}
                          onClick={() => toggleFeaturedCode(a.code)}
                        >
                          <BadgeIcon symbol={a.symbol} tier={a.tier} color={a.color} size={48} />
                          <strong>{a.name}</strong>
                          <span>{a.rarity}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" className="btn btn-primary btn-sm" disabled={savingFeatured} onClick={saveFeatured}>
                    {savingFeatured ? 'Menyimpan…' : `Simpan (${draftFeatured.length}/3)`}
                  </button>
                </div>
              ) : summary.featured_badges.length === 0 ? (
                <p className="empty">Belum ada badge terbuka. Selesaikan touring pertamamu untuk membuka badge pertamamu.</p>
              ) : (
                <div className="featured-strip">
                  {summary.featured_badges.map((a) => (
                    <a key={a.code} className="badge-tile" href={`#/pencapaian/${a.code}`}>
                      <BadgeIcon symbol={a.symbol} tier={a.tier} color={a.color} size={52} />
                      <strong>{a.name}</strong>
                      <span>{a.rarity}</span>
                    </a>
                  ))}
                </div>
              )}
            </section>

            {summary.next_milestones.length > 0 && (
              <section className="ach-card">
                <div className="ach-card-head">
                  <h2>Target berikutnya</h2>
                </div>
                <div className="milestone-list">
                  {summary.next_milestones.map((m) => (
                    <a key={m.code} className="milestone-row" href={`#/pencapaian/${m.code}`}>
                      <BadgeIcon symbol={m.symbol} tier={m.tier} color={m.color} size={44} locked />
                      <div className="milestone-main">
                        <div className="milestone-top">
                          <strong>{m.name}</strong>
                          <span className="tier-pill" style={{ color: m.color }}>{m.rarity}</span>
                        </div>
                        <div className="ach-bar is-thin">
                          <span style={{ width: `${m.progress_pct}%`, background: m.color }} />
                        </div>
                        <div className="milestone-meta">
                          <span>
                            {formatMetricValue(m.current_value, m.unit_divisor, '')} / {formatMetricValue(m.target, m.unit_divisor, m.unit)}
                          </span>
                          <span>+{numFmt.format(m.xp)} XP</span>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}

            <section className="ach-card">
              <div className="ach-card-head">
                <h2>Kategori pencapaian</h2>
              </div>
              <div className="cat-grid">
                {summary.categories.map((c) => (
                  <a key={c.code} className="cat-card" href={`#/pencapaian/kategori/${c.code}`}>
                    <div className="cat-card-top">
                      <BadgeIcon
                        symbol={c.symbol}
                        tier={c.current_tier ?? 'bronze'}
                        color={c.next?.color ?? '#D4AF37'}
                        size={42}
                        locked={!c.current_tier}
                      />
                      <span className="cat-count">{c.unlocked_count}/{c.total_count}</span>
                    </div>
                    <strong>{c.name}</strong>
                    <span className="cat-val">{formatMetricValue(c.current_value, c.unit_divisor, c.unit)}</span>
                  </a>
                ))}
              </div>
            </section>

            {summary.recent_unlocked.length > 0 && (
              <section className="ach-card">
                <div className="ach-card-head">
                  <h2>Baru saja terbuka</h2>
                </div>
                <div className="recent-list">
                  {summary.recent_unlocked.map((a) => (
                    <div key={a.code} className="recent-row-wrap">
                      <a className="recent-row" href={`#/pencapaian/${a.code}`}>
                        <BadgeIcon symbol={a.symbol} tier={a.tier} color={a.color} size={40} />
                        <div>
                          <strong>{a.name}</strong>
                          <span>{a.rarity} · +{numFmt.format(a.xp)} XP</span>
                        </div>
                        <span className="recent-date">{a.unlocked_at ? formatDay(a.unlocked_at) : ''}</span>
                      </a>
                      <button
                        type="button"
                        className="tour-share-btn"
                        onClick={() => setShareItem(a)}
                        aria-label={`Bagikan Story badge ${a.name}`}
                        title="Bagikan Story (WA / IG)"
                      >
                        <ShareIcon size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'collection' && (
          <div className="ach-stack">
            <div className="ach-filters">
              <div className="filter-chips" role="group" aria-label="Filter status badge">
                {(
                  [
                    ['all', 'Semua'],
                    ['unlocked', 'Terbuka'],
                    ['in_progress', 'Berjalan'],
                    ['locked', 'Terkunci'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`filter-chip ${statusFilter === val ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter(val)}
                    aria-pressed={statusFilter === val}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="filter-selects">
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Filter kategori">
                  <option value="">Semua kategori</option>
                  {summary.categories.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                  <option value="special">Special</option>
                </select>
                <select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} aria-label="Filter tier">
                  <option value="">Semua tier</option>
                  <option value="bronze">Bronze</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="platinum">Platinum</option>
                  <option value="legendary">Legendary</option>
                  <option value="special">Special</option>
                </select>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="empty">Tidak ada badge yang cocok dengan filter ini.</p>
            ) : (
              <div className="badge-grid">
                {items.map((a) => (
                  <div key={a.code} className="badge-tile-wrap">
                    <a
                      className={`badge-tile is-surface ${!a.unlocked ? 'is-locked-card' : ''} ${a.status === 'unavailable' ? 'is-unavail' : ''}`}
                      href={`#/pencapaian/${a.code}`}
                    >
                      <BadgeIcon symbol={a.symbol} tier={a.tier} color={a.color} size={52} locked={!a.unlocked} />
                      <strong>{a.name}</strong>
                      <span className="badge-tile-tier">{a.status === 'unavailable' ? 'Segera hadir' : a.rarity}</span>
                      {!a.unlocked && a.status === 'active' && (
                        <div className="ach-bar is-mini">
                          <span style={{ width: `${a.progress_pct}%`, background: a.color }} />
                        </div>
                      )}
                    </a>
                    {a.unlocked && (
                      <button
                        type="button"
                        className="badge-share-fab"
                        onClick={() => setShareItem(a)}
                        aria-label={`Bagikan Story badge ${a.name}`}
                        title="Bagikan Story (WA / IG)"
                      >
                        <ShareIcon size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'xp' && (
          <div className="ach-stack">
            <section className="ach-card">
              <div className="ach-card-head">
                <h2>Riwayat XP</h2>
                <span className="muted">{xpData ? `${xpData.total} transaksi` : 'Memuat…'}</span>
              </div>
              {xpData && xpData.transactions.length === 0 && (
                <p className="empty">Belum ada transaksi XP. Selesaikan touring pertamamu untuk mulai mengumpulkan XP.</p>
              )}
              {xpData && xpData.transactions.length > 0 && (
                <ul className="xp-list">
                  {xpData.transactions.map((tx) => (
                    <li key={tx.id} className="xp-row">
                      <div>
                        <strong>{tx.note || tx.source_event}</strong>
                        <span>{formatDay(tx.created_at)}</span>
                      </div>
                      <span className="xp-amount">+{numFmt.format(tx.amount)} XP</span>
                    </li>
                  ))}
                </ul>
              )}
              {xpData && xpData.total_pages > 1 && (
                <nav className="pagination">
                  <button type="button" className="btn btn-secondary btn-sm" disabled={xpPage <= 1} onClick={() => setXpPage((p) => p - 1)}>
                    ‹ Sebelumnya
                  </button>
                  <span className="pagination-info">Hal. {xpData.page} / {xpData.total_pages}</span>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={xpPage >= xpData.total_pages} onClick={() => setXpPage((p) => p + 1)}>
                    Berikutnya ›
                  </button>
                </nav>
              )}
            </section>
          </div>
        )}
        {shareItem && (
          <ShareAchievementCard
            achievement={shareItem}
            rankLabel={`Lv. ${lv.level} ${lv.rank_name}`}
            unlockedRatio={`${summary.unlocked_count}/${summary.total_count} Badge Terbuka`}
            onClose={() => setShareItem(null)}
          />
        )}
      </main>
    </div>
  );
}

function CategoryDetailView({ code }: { code: string }) {
  const [data, setData] = useState<{ category: AchievementCategorySummary; tiers: AchievementItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.achievementCategory(code).then(setData).catch((e) => setError(e.message));
  }, [code]);

  if (error) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/pencapaian">Kembali ke pencapaian</a>
      </div>
    );
  }
  if (!data) return <div className="boot" aria-busy="true" />;

  const { category: cat, tiers } = data;

  return (
    <div className="page">
      <Header />
      <main className="ach-shell">
        <a className="back-link" href="#/pencapaian">Pencapaian</a>

        <section className="ach-card">
          <h1 className="page-title">{cat.name}</h1>
          <p className="muted">{cat.description}</p>
          <div className="cat-hero-stat">
            <strong>{formatMetricValue(cat.current_value, cat.unit_divisor, cat.unit)}</strong>
            <span>{cat.unlocked_count} / {cat.total_count} tier terbuka</span>
          </div>
        </section>

        <div className="tier-list">
          {tiers.map((t) => (
            <a key={t.code} className={`tier-row ${t.unlocked ? 'is-unlocked' : ''}`} href={`#/pencapaian/${t.code}`}>
              <BadgeIcon symbol={t.symbol} tier={t.tier} color={t.color} size={52} locked={!t.unlocked} />
              <div className="tier-row-main">
                <div className="milestone-top">
                  <strong>{t.name}</strong>
                  <span className="tier-pill" style={{ color: t.color }}>{t.rarity}</span>
                </div>
                <p className="tier-row-desc">{t.description}</p>
                <div className="ach-bar is-thin">
                  <span style={{ width: `${t.progress_pct}%`, background: t.color }} />
                </div>
                <div className="milestone-meta">
                  <span>
                    {formatMetricValue(t.current_value, t.unit_divisor, '')} / {formatMetricValue(t.target, t.unit_divisor, t.unit)} ({t.progress_pct.toFixed(1).replace('.', ',')}%)
                  </span>
                  <span>+{numFmt.format(t.xp)} XP</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </main>
    </div>
  );
}

function AchievementDetailView({ code }: { code: string }) {
  const { user } = useApp();
  const [data, setData] = useState<{
    achievement: AchievementItem;
    related_tour: { id: string; name: string; ended_at: number } | null;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.achievementDetail(code).then(setData).catch((e) => setError(e.message));
  }, [code]);

  if (error) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/pencapaian">Kembali ke pencapaian</a>
      </div>
    );
  }
  if (!data) return <div className="boot" aria-busy="true" />;

  const { achievement: a, related_tour } = data;

  return (
    <div className="page">
      <Header />
      <main className="ach-shell">
        <a className="back-link" href="#/pencapaian">Pencapaian</a>

        <section className="ach-detail-card">
          <BadgeIcon symbol={a.symbol} tier={a.tier} color={a.color} size={112} locked={!a.unlocked} />
          <span className="tier-pill" style={{ color: a.color }}>{a.rarity}</span>
          <h1 className="page-title">{a.name}</h1>
          <p className="muted">{a.description}</p>

          <div className="ach-detail-progress">
            <div className="ach-bar">
              <span style={{ width: `${a.progress_pct}%`, background: a.color }} />
            </div>
            <div className="milestone-meta">
              <span>
                {a.status === 'unavailable'
                  ? 'Belum tersedia'
                  : `${formatMetricValue(a.current_value, a.unit_divisor, '')} / ${formatMetricValue(a.target, a.unit_divisor, a.unit)}`}
              </span>
              <span>{a.progress_pct.toFixed(1).replace('.', ',')}%</span>
            </div>
          </div>

          <dl className="ach-detail-facts">
            <div><dt>Reward XP</dt><dd>+{numFmt.format(a.xp)} XP</dd></div>
            <div><dt>Status</dt><dd>{a.unlocked ? 'Terbuka' : a.status === 'unavailable' ? 'Segera hadir' : 'Terkunci'}</dd></div>
            {a.unlocked_at && <div><dt>Dibuka pada</dt><dd>{formatDay(a.unlocked_at)}</dd></div>}
            <div><dt>Kode</dt><dd>{a.code}</dd></div>
          </dl>

          {a.unlocked && (
            <button type="button" className="btn btn-primary btn-block share-trigger" onClick={() => setShareOpen(true)}>
              <ShareIcon size={17} />
              Bagikan ke Story (WA / IG)
            </button>
          )}
          {related_tour && (
            <a className="btn btn-secondary btn-block" href={`#/riwayat/${related_tour.id}`}>
              Lihat touring terkait: {related_tour.name}
            </a>
          )}
        </section>
        {shareOpen && (
          <ShareAchievementCard achievement={a} riderName={user.name} onClose={() => setShareOpen(false)} />
        )}
      </main>
    </div>
  );
}
