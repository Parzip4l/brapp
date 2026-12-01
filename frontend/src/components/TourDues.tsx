import { useState, type FormEvent } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import type { DueStatus, Member, Tour, TourDue } from '../lib/types';
import { Bike } from './Bike';

const rpFmt = new Intl.NumberFormat('id-ID');
export const formatRp = (n: number) => `Rp ${rpFmt.format(n)}`;

function paymentStatus(due: TourDue, userId: number): DueStatus {
  return due.payments.find((p) => p.user_id === userId)?.status ?? 'unpaid';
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

  const myUnpaidTotal = dues.reduce((sum, d) => (paymentStatus(d, user.id) === 'unpaid' ? sum + d.amount : sum), 0);
  const myClaimedCount = dues.filter((d) => paymentStatus(d, user.id) === 'claimed').length;

  async function toggleClaim(due: TourDue, claimed: boolean) {
    const k = `claim-${due.id}`;
    setBusyKey(k);
    try {
      const r = await api.claimDue(tour.id, due.id, claimed);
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
    setBusyKey(k);
    try {
      const r = await api.verifyDue(tour.id, due.id, member.id, paid);
      onChange(r.dues);
      toast(paid ? `${member.name} ditandai sudah bayar` : `Verifikasi ${member.name} dibatalkan`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function removeDue(due: TourDue) {
    if (!confirm(`Hapus iuran "${due.title}" (${formatRp(due.amount)})?`)) return;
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

      {!tour.is_owner && myUnpaidTotal > 0 && (
        <p className="due-alert" role="status">
          <strong>Kamu perlu membayar iuran {formatRp(myUnpaidTotal)}.</strong> Setelah transfer/bayar, ketuk tombol{' '}
          <em>Saya sudah bayar</em> supaya pembuat tour bisa memverifikasi.
        </p>
      )}
      {!tour.is_owner && myUnpaidTotal === 0 && myClaimedCount > 0 && (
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
            const paidCount = members.filter((m) => paymentStatus(due, m.id) === 'verified').length;
            const claimedCount = members.filter((m) => paymentStatus(due, m.id) === 'claimed').length;
            const collected = paidCount * due.amount;
            const myStatus = paymentStatus(due, user.id);

            return (
              <article key={due.id} className="due-card">
                <header className="due-card-head">
                  <div className="due-card-title">
                    <h3>{due.title}</h3>
                    <span className="due-amount">{formatRp(due.amount)} <small>/ rider</small></span>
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
                  <span>Terkumpul {formatRp(collected)}</span>
                  {tour.is_owner && claimedCount > 0 && (
                    <span className="due-pending-tag">{claimedCount} menunggu verifikasi</span>
                  )}
                </p>

                {!tour.is_owner && (
                  <div className="due-my-bar">
                    <StatusBadge status={myStatus} />
                    {myStatus === 'unpaid' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyKey === `claim-${due.id}`}
                        onClick={() => toggleClaim(due, true)}
                      >
                        Saya sudah bayar
                      </button>
                    )}
                    {myStatus === 'claimed' && (
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        disabled={busyKey === `claim-${due.id}`}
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
                      const st = paymentStatus(due, m.id);
                      const busy = busyKey === `verify-${due.id}-${m.id}`;
                      return (
                        <li key={m.id} className={`due-member is-${st}`}>
                          <span className="rider-bike"><Bike user={m} size={18} /></span>
                          <span className="due-member-main">
                            <span className="due-member-name">{m.id === user.id ? `${m.name} (kamu)` : m.name}</span>
                            <StatusBadge status={st} />
                          </span>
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
                            <button
                              type="button"
                              className={`btn btn-sm ${st === 'claimed' ? 'btn-primary' : 'btn-secondary'}`}
                              disabled={busy}
                              onClick={() => toggleVerify(due, m, true)}
                            >
                              Verifikasi lunas
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <details className="due-details">
                    <summary>Lihat status anggota ({paidCount}/{members.length} lunas)</summary>
                    <ul className="due-members">
                      {members.map((m) => {
                        const st = paymentStatus(due, m.id);
                        return (
                          <li key={m.id} className={`due-member is-${st}`}>
                            <span className="rider-bike"><Bike user={m} size={18} /></span>
                            <span className="due-member-main">
                              <span className="due-member-name">{m.id === user.id ? `${m.name} (kamu)` : m.name}</span>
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
    if (amount <= 0) return setError('Nominal iuran harus lebih dari Rp 0.');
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
          placeholder="Mis. Penginapan & makan bersama"
          maxLength={100}
          required
        />
      </label>
      <label className="field">
        <span>Nominal per rider (Rp)</span>
        <input
          value={amount ? rpFmt.format(amount) : ''}
          onChange={(e) => setAmountRaw(e.target.value)}
          placeholder="150.000"
          inputMode="numeric"
          required
        />
      </label>
      <label className="field">
        <span>Catatan / rekening (opsional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Mis. Transfer BCA 1234567890 a.n. Budi sebelum Jumat"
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
