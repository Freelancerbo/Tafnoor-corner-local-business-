import { useState, type FormEvent } from 'react';
import { AlertCircle, Edit3, Loader2, MessageCircle, Plus, Trash2, X } from 'lucide-react';
import type { CustomerRecord, SupplierRecord } from '../../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDate } from '../../lib/format';

export function AdminCustomersTab({
  customers,
  storeName,
}: {
  customers: CustomerRecord[];
  storeName: string;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#280726]">Customers</h2>
        <p className="text-sm text-[#3B0D38]/65">
          Automatically built from placed orders ({customers.length} unique customers).
        </p>
      </div>

      {customers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
          <p className="font-display text-xl font-bold text-[#280726]">No customers yet</p>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Customers will appear here automatically after their first order.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#3B0D38]/10 text-xs text-[#3B0D38]/65 bg-[#FAF5F8]">
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Address</th>
                <th className="py-3 px-4 font-semibold text-right">Orders</th>
                <th className="py-3 px-4 font-semibold text-right">Total Spent</th>
                <th className="py-3 px-4 font-semibold text-right">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B0D38]/8">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF5F8]/60">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#280726]">{c.name}</p>
                    <p className="text-xs text-[#3B0D38]/60 tabular-nums">{c.phone}</p>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="text-[#3B0D38]/85 line-clamp-1">{c.address}</p>
                    <p className="text-xs text-[#3B0D38]/55">
                      {c.city}
                      {c.lastOrderAt ? ` · Last order ${formatPKTDate(c.lastOrderAt)}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#280726]">
                    {c.orderCount}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#3B0D38] whitespace-nowrap">
                    {formatPKR(c.totalSpent)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <a
                      href={buildWhatsAppUrl(
                        c.waNumber,
                        `Assalam-o-Alaikum ${c.name}, thank you for shopping with ${storeName}!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4E9F1] hover:bg-[#FEF3D9] text-xs font-semibold text-[#3B0D38]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface AdminSuppliersTabProps {
  token: string;
  suppliers: SupplierRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AdminSuppliersTab({
  token,
  suppliers,
  onRefresh,
  onToast,
}: AdminSuppliersTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [itemsSupplied, setItemsSupplied] = useState('');
  const [balanceOwed, setBalanceOwed] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const totalOwed = suppliers.reduce((sum, s) => sum + s.balanceOwed, 0);

  function openAdd() {
    setError(null);
    setEditingId(null);
    setName('');
    setPhone('');
    setAddress('');
    setItemsSupplied('');
    setBalanceOwed('0');
    setFormOpen(true);
  }

  function openEdit(s: SupplierRecord) {
    setError(null);
    setEditingId(s.id);
    setName(s.name);
    setPhone(s.phone);
    setAddress(s.address);
    setItemsSupplied(s.itemsSupplied);
    setBalanceOwed(String(s.balanceOwed));
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const bal = Math.max(0, Math.round(Number(balanceOwed) || 0));
    setSaving(true);
    try {
      const url = editingId ? `/api/admin/suppliers/${editingId}` : '/api/admin/suppliers';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          itemsSupplied: itemsSupplied.trim(),
          balanceOwed: bal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save supplier.');
        return;
      }
      onToast(editingId ? 'Supplier updated' : 'Supplier added');
      setFormOpen(false);
      await onRefresh();
    } catch {
      setError('Network error while saving supplier.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/admin/suppliers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      onToast('Supplier deleted');
      await onRefresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#280726]">Suppliers</h2>
          <p className="text-sm text-[#3B0D38]/65 tabular-nums">
            {suppliers.length} supplier(s) · Total balance owed: {formatPKR(totalOwed)}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="h-10 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      {suppliers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
          <p className="font-display text-xl font-bold text-[#280726]">No suppliers added yet</p>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Track wholesalers, items supplied, and balances owed in PKR.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#3B0D38]/10 text-xs text-[#3B0D38]/65 bg-[#FAF5F8]">
                <th className="py-3 px-4 font-semibold">Supplier</th>
                <th className="py-3 px-4 font-semibold">Items Supplied</th>
                <th className="py-3 px-4 font-semibold text-right">Products</th>
                <th className="py-3 px-4 font-semibold text-right">Balance Owed</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B0D38]/8">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAF5F8]/60">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#280726]">{s.name}</p>
                    <p className="text-xs text-[#3B0D38]/60 tabular-nums">
                      {s.phone || 'No phone'}
                      {s.address ? ` · ${s.address}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-[#3B0D38]/80 max-w-xs truncate">
                    {s.itemsSupplied || '—'}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[#3B0D38]/80">
                    {s.productCount}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#280726] whitespace-nowrap">
                    {formatPKR(s.balanceOwed)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${s.name}`}
                        onClick={() => openEdit(s)}
                        className="p-2 rounded-lg text-[#3B0D38]/70 hover:bg-[#F4E9F1] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {confirmDeleteId === s.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#C2186A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${s.name}`}
                          onClick={() => setConfirmDeleteId(s.id)}
                          className="p-2 rounded-lg text-[#3B0D38]/50 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280726]/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#FCF9FA] rounded-3xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-bold text-[#280726]">
                {editingId ? 'Edit Supplier' : 'Add Supplier'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F4E9F1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Supplier Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Items Supplied</label>
                <input
                  type="text"
                  value={itemsSupplied}
                  onChange={(e) => setItemsSupplied(e.target.value)}
                  placeholder="e.g., Kitchen organizers, ceramic mugs"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Balance Owed (PKR)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={balanceOwed}
                  onChange={(e) => setBalanceOwed(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
