import { useState, type FormEvent } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import type { DuePayment, DueStatus, Member, Tour, TourDue } from '../lib/types';
import { Bike } from './Bike';

const rpFmt = new Intl.NumberFormat('id-ID');
export const formatRp = (n: number) => `Rp ${rpFmt.format(n)}`;

function findPayment(due: TourDue, userId: number): DuePayment | undefined {
  return due.payments.find((p) => p.user_id === userId);
}

function paymentStatus(due: TourDue, userId: number): DueStatus {
  return findPayment(due, userId)?.status ?? 'unpaid';
}

export function TourDues({
  tour,
  members,
  dues,
  onChange,
}: {
  tour: Tour;
  members: Member[];
  dues: TourDue[];
  onChange(next: TourDue[]): void;
}) {
  const { user, toast } = useApp();
  const [adding, setAdding] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});

  const myUnpaidCount = dues.filter((d) => paymentStatus(d, user.id) === 'unpaid').length;
  const myClaimedCount = dues.filter((d) => paymentStatus(d, user.id) === 'claimed').length;

  function parseDraft(key: string, fallback: number): number {
    if (key in draftAmounts) return Number(draftAmounts[key].replace(/[^0-9]/g, '')) || 0;
    return fallback;
  }

  function setDraft(key: string, raw: string) {
    setDraftAmounts((cur) => ({ ...cur, [key]: raw.replace(/[^0-9]/g, '') }));
  }

  async function toggleClaim(due: TourDue, claimed: boolean) {
    const k = `claim-${due.id}`;
    const amt = claimed ? parseDraft(k, due.amount) : undefined;
    if (claimed && (!amt || amt <= 0)) {
      toast('Masukkan nominal yang kamu bayar dulu');
      return;
    }
    setBusyKey(k);
    try {
      const r = await api.claimDue(tour.id, due.id, claimed, amt);
      onChange(r.dues);
      toast(claimed ? 'Konfirmasi bayar dikirim ke pembuat tour' : 'Konfirmasi bayar dibatalkan');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleVerify(due: TourDue, member: Member, paid: boolean) {
    const k = `verify-${due.id}-${member.id}`;
    const existing = findPayment(due, member.id);
    const amt = paid ? parseDraft(k, existing?.amount || due.amount) : undefined;
    setBusyKey(k);
    try {
      const r = await api.verifyDue(tour.id, due.id, member.id, paid, amt);
      onChange(r.dues);
      toast(paid ? `${member.name} ditandai sudah bayar` : `Verifikasi ${member.name} dibatalkan`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function removeDue(due: TourDue) {
    if (!confirm(`Hapus iuran "${due.title}"?`)) return;
    const k = `del-${due.id}`;
    setBusyKey(k);
    try {
      const r = await api.deleteDue(tour.id, due.id);
      onChange(r.dues);
      toast('Iuran dihapus');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="dues-section" aria-labelledby="dues-title">
      <div className="dues-head">
        <h2 id="dues-title" className="section-title">Iuran touring</h2>
        {tour.is_owner && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding((v) => !v)}>
            {adding ? 'Tutup' : '+ Buat iuran'}
          </button>
        )}
      </div>

      {!tour.is_owner && myUnpaidCount > 0 && (
        <p className="due-alert" role="status">
          <strong>Kamu punya {myUnpaidCount} iuran yang belum dibayar.</strong> Masukkan nominal yang kamu bayar lalu ketuk{' '}
          <em>Saya sudah bayar</em> supaya pembuat tour bisa memverifikasi.
        </p>
      )}
      {!tour.is_owner && myUnpaidCount === 0 && myClaimedCount > 0 && (
        <p className="due-alert is-waiting" role="status">
          Pembayaranmu sedang menunggu verifikasi dari pembuat tour.
        </p>
      )}

      {tour.is_owner && adding && (
        <CreateDueForm
          tourId={tour.id}
          onCreated={(next) => {
            onChange(next);
            setAdding(false);
            toast('Iuran dibuat');
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {dues.length === 0 ? (
        <p className="empty">
          {tour.is_owner
            ? 'Belum ada iuran. Buat iuran kalau ada patungan makan, penginapan, atau kas rombongan.'
            : 'Belum ada iuran untuk tour ini.'}
        </p>
      ) : (
        <div className="dues-list">
          {dues.map((due) => {
            const paidPayments = due.payments.filter((p) => p.status === 'verified');
            const paidCount = members.filter((m) => paymentStatus(due, m.id) === 'verified').length;
            const claimedCount = members.filter((m) => paymentStatus(due, m.id) === 'claimed').length;
            const collected = paidPayments.reduce((sum, p) => sum + (p.amount > 0 ? p.amount : due.amount), 0);
            const myPay = findPayment(due, user.id);
            const myStatus: DueStatus = myPay?.status ?? 'unpaid';
            const claimKey = `claim-${due.id}`;
            const myDraftAmt = parseDraft(claimKey, due.amount);

            return (
              <article key={due.id} className="due-card">
                <header className="due-card-head">
                  <div className="due-card-title">
                    <h3>{due.title}</h3>
                    {due.amount > 0 ? (
                      <span className="due-amount">{formatRp(due.amount)} <small>/ rider (patokan)</small></span>
                    ) : (
                      <span className="due-flex-tag">Nominal dinamis per rider</span>
                    )}
                  </div>
                  {tour.is_owner && (
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm"
                      disabled={busyKey === `del-${due.id}`}
                      onClick={() => removeDue(due)}
                    >
                      Hapus
                    </button>
                  )}
                </header>

                {due.note && <p className="due-note">{due.note}</p>}

                <p className="due-meta">
                  <span>{paidCount}/{members.length} rider lunas</span>
                  <span>Terkumpul <strong>{formatRp(collected)}</strong></span>
                  {tour.is_owner && claimedCount > 0 && (
                    <span className="due-pending-tag">{claimedCount} menunggu verifikasi</span>
                  )}
                </p>

                {!tour.is_owner && (
                  <div className="due-my-bar">
                    <div className="due-my-status">
                      <StatusBadge status={myStatus} />
                      {myPay && myPay.amount > 0 && (
                        <span className="due-paid-val">{formatRp(myPay.amount)}</span>
                      )}
                    </div>
                    {myStatus === 'unpaid' && (
                      <div className="due-pay-controls">
                        <label className="due-amt-box">
                          <span>Rp</span>
                          <input
                            value={myDraftAmt ? rpFmt.format(myDraftAmt) : ''}
                            onChange={(e) => setDraft(claimKey, e.target.value)}
                            placeholder="Nominal"
                            inputMode="numeric"
                            aria-label="Nominal yang dibayar"
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyKey === claimKey}
                          onClick={() => toggleClaim(due, true)}
                        >
                          Saya sudah bayar
                        </button>
                      </div>
                    )}
                    {myStatus === 'claimed' && (
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        disabled={busyKey === claimKey}
                        onClick={() => toggleClaim(due, false)}
                      >
                        Batalkan
                      </button>
                    )}
                  </div>
                )}

                {tour.is_owner ? (
                  <ul className="due-members">
                    {members.map((m) => {
                      const pay = findPayment(due, m.id);
                      const st: DueStatus = pay?.status ?? 'unpaid';
                      const vKey = `verify-${due.id}-${m.id}`;
                      const busy = busyKey === vKey;
                      const draftVal = parseDraft(vKey, pay?.amount || due.amount);
                      return (
                        <li key={m.id} className={`due-member is-${st}`}>
                          <span className="rider-bike"><Bike user={m} size={18} /></span>
                          <span className="due-member-main">
                            <span className="due-member-name">{m.id === user.id ? `${m.name} (kamu)` : m.name}</span>
                            <span className="due-member-meta">
                              <StatusBadge status={st} />
                              {st === 'verified' && pay && pay.amount > 0 && (
                                <span className="due-paid-val">{formatRp(pay.amount)}</span>
                              )}
                            </span>
                          </span>
                          <div className="due-member-act">
                            {st === 'verified' ? (
                              <button
                                type="button"
                                className="btn btn-quiet btn-sm"
                                disabled={busy}
                                onClick={() => toggleVerify(due, m, false)}
                              >
                                Batalkan
                              </button>
                            ) : (
                              <>
                                <label className="due-amt-box is-mini">
                                  <span>Rp</span>
                                  <input
                                    value={draftVal ? rpFmt.format(draftVal) : ''}
                                    onChange={(e) => setDraft(vKey, e.target.value)}
                                    placeholder="0"
                                    inputMode="numeric"
                                    aria-label={`Nominal ${m.name}`}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${st === 'claimed' ? 'btn-primary' : 'btn-secondary'}`}
                                  disabled={busy}
                                  onClick={() => toggleVerify(due, m, true)}
                                >
                                  Verifikasi
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <details className="due-details">
                    <summary>Lihat status anggota ({paidCount}/{members.length} lunas)</summary>
                    <ul className="due-members">
                      {members.map((m) => {
                        const pay = findPayment(due, m.id);
                        const st: DueStatus = pay?.status ?? 'unpaid';
                        return (
                          <li key={m.id} className={`due-member is-${st}`}>
                            <span className="rider-bike"><Bike user={m} size={18} /></span>
                            <span className="due-member-main">
                              <span className="due-member-name">{m.id === user.id ? `${m.name} (kamu)` : m.name}</span>
                              {pay && pay.amount > 0 && <span className="due-paid-val">{formatRp(pay.amount)}</span>}
                            </span>
                            <StatusBadge status={st} />
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function StatusBadge({ status }: { status: DueStatus }) {
  if (status === 'verified') return <span className="due-badge is-verified">Lunas</span>;
  if (status === 'claimed') return <span className="due-badge is-claimed">Menunggu verifikasi</span>;
  return <span className="due-badge is-unpaid">Belum bayar</span>;
}

function CreateDueForm({
  tourId,
  onCreated,
  onCancel,
}: {
  tourId: string;
  onCreated(dues: TourDue[]): void;
  onCancel(): void;
}) {
  const [title, setTitle] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amount = Number(amountRaw.replace(/[^0-9]/g, '')) || 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Nama iuran wajib diisi.');
    setBusy(true);
    setError(null);
    try {
      const r = await api.createDue(tourId, { title: title.trim(), amount, note: note.trim() });
      onCreated(r.dues);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="panel due-form" onSubmit={submit}>
      <label className="field">
        <span>Nama iuran</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Mis. Patungan penginapan & makan"
          maxLength={100}
          required
        />
      </label>
      <label className="field">
        <span>Nominal patokan (Rp, opsional)</span>
        <input
          value={amount ? rpFmt.format(amount) : ''}
          onChange={(e) => setAmountRaw(e.target.value)}
          placeholder="Kosongkan jika bebas / beda tiap rider"
          inputMode="numeric"
        />
        <small>Kosongkan kalau nominal tiap rider berbeda. Rider bisa mengisi nominalnya sendiri saat konfirmasi bayar.</small>
      </label>
      <label className="field">
        <span>Catatan / rekening (opsional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Mis. Transfer BCA 1234567890 a.n. Budi"
          maxLength={300}
        />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="due-form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan iuran'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Batal
        </button>
      </div>
    </form>
  );
}
