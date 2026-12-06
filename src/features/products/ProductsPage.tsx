import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ExternalLink,
  Info,
  MapPin,
  Minus,
  Package,
  Pencil,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { AsaasCheckoutBox } from '../../shared/components/AsaasCheckoutBox';
import { backend } from '../../infrastructure/backend';
import {
  formatDateBR,
  formatMoney,
  isAdminRole,
  isStaffOrAdminRole,
  isSuperAdminRole,
  type ClinicSettings,
  type InventoryItem,
  type Product,
  type ProductOrder,
  type Service,
  type User,
} from '../../domain/types';
import { WhatsAppSymbolSvg } from '../admin/AdminPanel';
import { normalizeBrWhatsApp } from '../booking/BookingHome';

interface ProductsPageProps {
  user: User;
  clinic: ClinicSettings;
  products: Product[];
  orders: ProductOrder[];
  services: Service[];
  onRefresh: () => Promise<void>;
  onUserUpdated: (user: User) => void;
}

const SUGGESTED_CATEGORIES = ['Skincare', 'Sobrancelhas', 'Capilar', 'Corporal', 'Kits'];

function buildProductOrderMessage(order: ProductOrder, clinicName: string): string {
  const methodLabel =
    order.payment_method === 'pix'
      ? 'Pix'
      : order.payment_method === 'card'
        ? 'Cartão'
        : 'Combinar pagamento no WhatsApp';
  const deliveryLabel = order.delivery_mode === 'pickup' ? 'Retirar no Studio' : 'Combinar entrega';

  return [
    `PEDIDO DE PRODUTO #${order.id}`,
    `Olá! Acabei de realizar um pedido no ${clinicName}:`,
    `• Produto: ${order.product_name}`,
    `• Quantidade: ${order.quantity}x`,
    `• Total: ${formatMoney(order.total_cents)}`,
    `• Pagamento: ${methodLabel} (${order.payment_status === 'paid' ? 'Pago no app' : 'Pendente'})`,
    `• Entrega: ${deliveryLabel}`,
    `• Cliente: ${order.client_name}`,
    order.notes ? `• Observação: ${order.notes}` : '',
    `Por favor, confirme meu pedido!`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function ProductsPage({
  user,
  clinic,
  products,
  orders,
  services,
  onRefresh,
  onUserUpdated,
}: ProductsPageProps) {
  const isAdmin = isAdminRole(user.role);
  const isStaffOrAdmin = isStaffOrAdminRole(user.role);
  const ownerProviderId = user.role === 'admin' || user.role === 'super_admin' ? user.id : user.provider_id || undefined;

  const [subTab, setSubTab] = useState<'catalog' | 'orders' | 'inventory'>('catalog');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [invFormOpen, setInvFormOpen] = useState(false);
  const [editingInvId, setEditingInvId] = useState<number | null>(null);
  const [invName, setInvName] = useState('');
  const [invEntryDate, setInvEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invExpiryDate, setInvExpiryDate] = useState('');
  const [invYield, setInvYield] = useState('9');
  const [invServiceIds, setInvServiceIds] = useState<number[]>([]);
  const [savingInv, setSavingInv] = useState(false);

  const loadInventory = () => {
    if (!isAdmin) return;
    backend.getInventory(ownerProviderId).then(setInventory).catch(() => undefined);
  };

  useEffect(() => {
    loadInventory();
  }, [isAdmin, ownerProviderId]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [orderFilter, setOrderFilter] = useState<'all' | 'paid' | 'pending' | 'cancelled'>('all');

  // CRUD Admin de Produtos
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Skincare');
  const [priceReais, setPriceReais] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Carrossel de fotos dos cards (troca 4s, swipe, contador 2s)
  const [activePhotoByProduct, setActivePhotoByProduct] = useState<Record<number, number>>({});
  const [counterVisibleByProduct, setCounterVisibleByProduct] = useState<Record<number, boolean>>({});
  const counterTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const swipeStartRef = useRef<{ productId: number; x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const shownCounterOnceRef = useRef<Set<number>>(new Set());

  // Modais
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [detailsModalProduct, setDetailsModalProduct] = useState<Product | null>(null);
  const [buyModalProduct, setBuyModalProduct] = useState<Product | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Product | null>(null);
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<ProductOrder | null>(null);
  const [confirmWhatsappOrder, setConfirmWhatsappOrder] = useState<ProductOrder | null>(null);

  // Estado da compra
  const [quantity, setQuantity] = useState(1);
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'delivery'>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card' | 'whatsapp'>('pix');
  const [buyPhone, setBuyPhone] = useState(user.phone || '');
  const [buyNotes, setBuyNotes] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);

  useEffect(() => {
    setBuyPhone(user.phone || '');
  }, [user.phone]);

  const categoriesList = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    return unique;
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.payment_status === orderFilter);
  }, [orders, orderFilter]);

  const paidOrdersCount = useMemo(
    () => orders.filter((o) => o.payment_status === 'paid').length,
    [orders]
  );
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.payment_status === 'pending').length,
    [orders]
  );

  const flashCounter = (productId: number) => {
    setCounterVisibleByProduct((prev) => ({ ...prev, [productId]: true }));
    if (counterTimersRef.current[productId]) {
      clearTimeout(counterTimersRef.current[productId]);
    }
    counterTimersRef.current[productId] = setTimeout(() => {
      setCounterVisibleByProduct((prev) => ({ ...prev, [productId]: false }));
    }, 2000);
  };

  useEffect(() => {
    filteredProducts.forEach((p) => {
      if (p.photos.length > 0 && !shownCounterOnceRef.current.has(p.id)) {
        shownCounterOnceRef.current.add(p.id);
        flashCounter(p.id);
      }
    });
  }, [filteredProducts.map((p) => p.id).join(',')]);

  useEffect(() => {
    const multiProducts = filteredProducts.filter((p) => p.photos.length > 1);
    if (multiProducts.length === 0) return;

    const interval = setInterval(() => {
      setActivePhotoByProduct((prev) => {
        const next = { ...prev };
        for (const p of multiProducts) {
          next[p.id] = ((prev[p.id] ?? 0) + 1) % p.photos.length;
        }
        return next;
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [filteredProducts]);

  const stepPhoto = (product: Product, delta: number) => {
    if (product.photos.length <= 1) return;
    setActivePhotoByProduct((prev) => {
      const cur = prev[product.id] ?? 0;
      const next = (cur + delta + product.photos.length) % product.photos.length;
      return { ...prev, [product.id]: next };
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Skincare');
    setPriceReais('');
    setStockQty('10');
    setDescription('');
    setPhotos([]);
    setErrorMsg('');
  };

  const startEditProduct = (prod: Product) => {
    setEditingId(prod.id);
    setName(prod.name);
    setCategory(prod.category || 'Skincare');
    setPriceReais(String((prod.price_cents || 0) / 100));
    setStockQty(String(prod.stock_qty ?? 0));
    setDescription(prod.description || '');
    setPhotos(prod.photos || []);
    setErrorMsg('');
    setFormOpen(true);
  };

  const handlePhotoUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(fileList)) {
        const url = await backend.uploadServicePhoto(file);
        uploaded.push(url);
      }
      setPhotos((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar foto do produto.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setErrorMsg('');
    try {
      const priceCents = Math.round((Number(priceReais.replace(',', '.')) || 0) * 100);
      const ownerProviderId = user.role === 'admin' || user.role === 'super_admin' ? user.id : user.provider_id || undefined;
      await backend.saveProduct(editingId, {
        name,
        category,
        description,
        price_cents: priceCents,
        stock_qty: Number(stockQty) || 0,
        photos,
      }, ownerProviderId);
      resetForm();
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!confirmDeleteProduct) return;
    setBusyProductId(confirmDeleteProduct.id);
    try {
      await backend.deleteProduct(confirmDeleteProduct.id);
      setConfirmDeleteProduct(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir produto.');
    } finally {
      setBusyProductId(null);
    }
  };

  const openBuyModal = (prod: Product) => {
    setErrorMsg('');
    setDetailsModalProduct(null);
    setQuantity(1);
    setDeliveryMode('pickup');
    setPaymentMethod('pix');
    setBuyPhone(user.phone || '');
    setBuyNotes('');
    setBuyModalProduct(prod);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyModalProduct) return;
    setErrorMsg('');
    try {
      let activeUser = user;
      if (!user.phone && buyPhone.trim()) {
        activeUser = await backend.updateUserProfile(user.id, { phone: buyPhone.trim() });
        onUserUpdated(activeUser);
      } else if (!activeUser.phone && !buyPhone.trim()) {
        throw new Error('Informe seu número de WhatsApp para concluir o pedido.');
      }

      const order = await backend.createProductOrder(activeUser, {
        productId: buyModalProduct.id,
        quantity,
        paymentMethod,
        deliveryMode,
        notes: buyNotes,
      });
      setBuyModalProduct(null);
      await onRefresh();
      setConfirmWhatsappOrder(order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao finalizar pedido.');
    }
  };

  const handleConfirmOrderPayment = async (order: ProductOrder) => {
    setBusyOrderId(order.id);
    try {
      await backend.updateProductOrderStatus(order.id, 'paid', order.payment_method);
      await onRefresh();
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleExecuteCancelOrder = async () => {
    if (!confirmCancelOrder) return;
    setBusyOrderId(confirmCancelOrder.id);
    try {
      await backend.updateProductOrderStatus(confirmCancelOrder.id, 'cancelled');
      setConfirmCancelOrder(null);
      await onRefresh();
    } finally {
      setBusyOrderId(null);
    }
  };

  const clinicDigits = normalizeBrWhatsApp(clinic.provider_whatsapp);

  return (
    <div className="space-y-4">
      {/* Sub-navegação Catálogo x Pedidos x Estoque */}
      <div
        className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} rounded-2xl border p-1 shadow-xs`}
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className="rounded-xl py-2.5 text-xs font-extrabold transition"
          style={
            subTab === 'catalog'
              ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
              : { color: 'var(--text)', opacity: 0.72 }
          }
        >
          Catálogo ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('orders')}
          className="rounded-xl py-2.5 text-xs font-extrabold transition"
          style={
            subTab === 'orders'
              ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
              : { color: 'var(--text)', opacity: 0.72 }
          }
        >
          {isStaffOrAdmin ? `Pedidos (${orders.length})` : `Meus pedidos (${orders.length})`}
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setSubTab('inventory')}
            className="rounded-xl py-2.5 text-xs font-extrabold transition"
            style={
              subTab === 'inventory'
                ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                : { color: 'var(--text)', opacity: 0.72 }
            }
          >
            Estoque ({inventory.length})
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
          {errorMsg}
        </div>
      )}

      {subTab === 'inventory' && isAdmin && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
              ESTOQUE INTERNO ({inventory.length})
            </p>
            <button
              type="button"
              onClick={() => {
                if (invFormOpen) {
                  setInvFormOpen(false);
                  setEditingInvId(null);
                } else {
                  setEditingInvId(null);
                  setInvName('');
                  setInvEntryDate(new Date().toISOString().slice(0, 10));
                  setInvExpiryDate('');
                  setInvYield('9');
                  setInvServiceIds([]);
                  setInvFormOpen(true);
                }
              }}
              className="brand-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold shadow-sm"
            >
              {invFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {invFormOpen ? 'Fechar' : 'Novo item de estoque'}
            </button>
          </div>

          {invFormOpen && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingInv(true);
                setErrorMsg('');
                try {
                  await backend.saveInventoryItem(
                    editingInvId,
                    {
                      name: invName,
                      entry_date: invEntryDate,
                      expiry_date: invExpiryDate,
                      yield_remaining: Number(invYield) || 0,
                      linked_service_ids: invServiceIds,
                    },
                    ownerProviderId
                  );
                  setInvFormOpen(false);
                  setEditingInvId(null);
                  loadInventory();
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar item de estoque.');
                } finally {
                  setSavingInv(false);
                }
              }}
              className="brand-card p-4 space-y-3"
            >
              <h3 className="text-xs font-extrabold uppercase tracking-wider">
                {editingInvId ? 'Editar Produto de Uso Interno' : 'Cadastrar Produto de Uso no Estabelecimento'}
              </h3>

              <input
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="Nome do produto (Ex: Ácido Hialurônico, Henna...)"
                className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">Entrada do produto *</label>
                  <input
                    required
                    type="date"
                    value={invEntryDate}
                    onChange={(e) => setInvEntryDate(e.target.value)}
                    className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">Data de validade *</label>
                  <input
                    required
                    type="date"
                    value={invExpiryDate}
                    onChange={(e) => setInvExpiryDate(e.target.value)}
                    className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold mb-1">
                  Rendimento (aplicações/usos — alerta no WhatsApp quando chegar a 3 ou menos) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={invYield}
                  onChange={(e) => setInvYield(e.target.value)}
                  className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>

              {services.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-[10.5px] font-bold">
                    Vincular aos serviços realizados (baixa 1 rendimento ao finalizar o serviço):
                  </label>
                  <div
                    className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto rounded-xl border bg-white p-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {services.map((svc) => (
                      <label key={svc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={invServiceIds.includes(svc.id)}
                          onChange={(e) => {
                            setInvServiceIds((prev) =>
                              e.target.checked ? [...prev, svc.id] : prev.filter((id) => id !== svc.id)
                            );
                          }}
                        />
                        <span className="truncate">{svc.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingInv}
                className="brand-btn w-full rounded-xl py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                {savingInv ? 'Salvando...' : editingInvId ? 'Atualizar Estoque' : 'Salvar no Estoque'}
              </button>
            </form>
          )}

          {inventory.length === 0 ? (
            <div className="brand-card p-6 text-center space-y-1.5">
              <Package className="h-8 w-8 mx-auto opacity-30" />
              <p className="text-xs font-bold">Nenhum produto de uso interno cadastrado.</p>
              <p className="text-[11px] opacity-65">
                Cadastre produtos com rendimento e vincule aos serviços para controle automático de estoque.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {inventory.map((item) => {
                const isLow = item.yield_remaining <= 3;
                const linkedNames = services
                  .filter((s) => item.linked_service_ids.includes(s.id))
                  .map((s) => s.name);
                return (
                  <article
                    key={item.id}
                    className="rounded-[22px] border p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: isLow ? '#FCA5A5' : 'var(--border)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold truncate">{item.name}</p>
                        <p className="text-[11px] opacity-70">
                          Entrada: {formatDateBR(item.entry_date)} · Validade: {formatDateBR(item.expiry_date)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shrink-0 ${
                          isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        Rendimento: {item.yield_remaining}
                      </span>
                    </div>

                    {isLow && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>Rendimento baixo (≤ 3): necessário realizar nova compra!</span>
                      </div>
                    )}

                    {linkedNames.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {linkedNames.map((n) => (
                          <span
                            key={n}
                            className="rounded-full border px-2 py-0.5 text-[10px] font-semibold opacity-80"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            {n}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInvId(item.id);
                          setInvName(item.name);
                          setInvEntryDate(item.entry_date);
                          setInvExpiryDate(item.expiry_date);
                          setInvYield(String(item.yield_remaining));
                          setInvServiceIds(item.linked_service_ids || []);
                          setInvFormOpen(true);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border bg-white py-2 text-xs font-bold"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await backend.deleteInventoryItem(item.id, ownerProviderId);
                          loadInventory();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'catalog' && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex items-center justify-between px-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
                PRODUTOS DO STUDIO ({products.length})
              </p>
              <button
                type="button"
                onClick={() => {
                  if (formOpen) {
                    setFormOpen(false);
                    resetForm();
                  } else {
                    resetForm();
                    setFormOpen(true);
                  }
                }}
                className="brand-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold shadow-sm"
              >
                {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {formOpen ? 'Fechar' : 'Novo produto'}
              </button>
            </div>
          )}

          {isAdmin && formOpen && (
            <form onSubmit={handleSaveProduct} className="brand-card p-4 space-y-3">
              <h2 className="text-sm font-extrabold">
                {editingId ? 'Editar Produto' : 'Cadastrar Produto'}
              </h2>

              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do produto (Ex: Sérum Facial Vitamina C WB)"
                className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />

              <div className="space-y-1.5">
                <input
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Categoria (Ex: Skincare)"
                  className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                  {SUGGESTED_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold transition"
                      style={
                        category === cat
                          ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                          : { backgroundColor: 'var(--bg)', color: 'var(--text)', borderColor: 'var(--border)' }
                      }
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold opacity-65 mb-1">Preço (R$)</label>
                  <input
                    required
                    type="text"
                    inputMode="decimal"
                    value={priceReais}
                    onChange={(e) => setPriceReais(e.target.value)}
                    placeholder="149,90"
                    className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold opacity-65 mb-1">Estoque (unid.)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>

              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descrição, modo de uso e benefícios do produto..."
                className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold opacity-70">
                    Fotos do produto ({photos.length})
                  </label>
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed px-3 py-1.5 text-[11px] font-bold cursor-pointer bg-white hover:bg-black/5">
                    <Camera className="h-3.5 w-3.5" />
                    {uploadingPhoto ? 'Enviando...' : 'Adicionar fotos'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingPhoto}
                      className="hidden"
                      onChange={(e) => {
                        handlePhotoUpload(e.target.files);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>

                {photos.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {photos.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden border bg-black/5">
                        <img src={url} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                          title="Remover foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingProduct || uploadingPhoto}
                  className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingProduct ? 'Salvando...' : editingId ? 'Atualizar produto' : 'Cadastrar produto'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setFormOpen(false);
                  }}
                  className="rounded-xl border bg-white px-4 py-2.5 text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Filtros horizontais de categoria */}
          {categoriesList.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold border transition"
                style={
                  selectedCategory === 'all'
                    ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                    : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
                }
              >
                Todos
              </button>
              {categoriesList.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className="shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold border transition"
                  style={
                    selectedCategory === cat
                      ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                      : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
                  }
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div
              className="rounded-[24px] border p-8 text-center space-y-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
              }}
            >
              <ShoppingBag className="h-8 w-8 mx-auto opacity-35" />
              <p className="text-xs font-bold">Nenhum produto disponível no momento.</p>
              <p className="text-[11px] opacity-65">
                {isAdmin
                  ? 'Clique em "Novo produto" acima para adicionar itens de skincare, sobrancelhas ou home care à loja.'
                  : 'Em breve os produtos selecionados pelo Studio aparecerão aqui.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredProducts.map((prod) => {
                const activeIdx =
                  prod.photos.length > 0 ? (activePhotoByProduct[prod.id] ?? 0) % prod.photos.length : 0;
                const currentPhoto = prod.photos[activeIdx] || '';
                const showCounter = Boolean(counterVisibleByProduct[prod.id]);
                const outOfStock = prod.stock_qty <= 0;

                return (
                  <article
                    key={prod.id}
                    className="rounded-[24px] border overflow-hidden transition"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      boxShadow: '0 6px 22px rgba(20, 17, 15, 0.05)',
                    }}
                  >
                    {/* Carrossel sem setas + auto 4s + swipe + contador 2s */}
                    {currentPhoto ? (
                      <div
                        className="relative aspect-[16/10] w-full bg-[#1C1814] select-none touch-pan-y overflow-hidden"
                        onTouchStart={(e) => {
                          const t = e.touches[0];
                          swipeStartRef.current = { productId: prod.id, x: t.clientX, y: t.clientY };
                        }}
                        onTouchEnd={(e) => {
                          const start = swipeStartRef.current;
                          swipeStartRef.current = null;
                          if (!start || start.productId !== prod.id) return;
                          const t = e.changedTouches[0];
                          const dx = t.clientX - start.x;
                          const dy = t.clientY - start.y;
                          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
                            suppressClickRef.current = true;
                            stepPhoto(prod, dx < 0 ? 1 : -1);
                          }
                        }}
                        onMouseDown={(e) => {
                          swipeStartRef.current = { productId: prod.id, x: e.clientX, y: e.clientY };
                        }}
                        onMouseUp={(e) => {
                          const start = swipeStartRef.current;
                          swipeStartRef.current = null;
                          if (!start || start.productId !== prod.id) return;
                          const dx = e.clientX - start.x;
                          if (Math.abs(dx) > 40) {
                            suppressClickRef.current = true;
                            stepPhoto(prod, dx < 0 ? 1 : -1);
                          }
                        }}
                      >
                        <img
                          src={currentPhoto}
                          alt={prod.name}
                          draggable={false}
                          onClick={() => {
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            setLightboxUrl(currentPhoto);
                          }}
                          className="h-full w-full object-cover cursor-zoom-in transition-opacity duration-500"
                        />

                        <span className="absolute top-3 left-3 rounded-full bg-white/95 backdrop-blur-xs px-3 py-1 text-[10.5px] font-bold text-[#14110F] shadow-sm">
                          {prod.category}
                        </span>

                        {prod.photos.length > 1 && (
                          <span
                            className={`absolute top-3 right-3 rounded-full bg-black/65 backdrop-blur-xs px-2.5 py-1 text-[10.5px] font-bold text-white transition-opacity duration-300 pointer-events-none ${
                              showCounter ? 'opacity-100' : 'opacity-0'
                            }`}
                          >
                            {activeIdx + 1}/{prod.photos.length}
                          </span>
                        )}

                        {prod.photos.length > 1 && (
                          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5">
                            {prod.photos.map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-1.5 rounded-full transition-all ${
                                  idx === activeIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="px-5 pt-4 flex justify-center">
                        <span
                          className="rounded-full px-3 py-1 text-[10.5px] font-bold"
                          style={{
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-accent)',
                          }}
                        >
                          {prod.category}
                        </span>
                      </div>
                    )}

                    <div className="p-5 space-y-3">
                      <div className="text-center space-y-1">
                        {isSuperAdminRole(user.role) && (
                          <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
                            ID Produto: #{prod.id}
                          </span>
                        )}
                        <div className="flex justify-center">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: outOfStock
                                ? '#FFE4E6'
                                : prod.stock_qty <= 3
                                  ? '#FEF3C7'
                                  : '#E3F7ED',
                              color: outOfStock ? '#BE123C' : prod.stock_qty <= 3 ? '#92400E' : '#166534',
                            }}
                          >
                            <Package className="h-2.5 w-2.5" />
                            {outOfStock
                              ? 'Esgotado'
                              : prod.stock_qty <= 3
                                ? `Últimas ${prod.stock_qty} unid.`
                                : `${prod.stock_qty} disponíveis`}
                          </span>
                        </div>
                        <h3 className="text-[17px] font-extrabold leading-snug">{prod.name}</h3>
                        <p className="text-[19px] font-black" style={{ color: 'var(--brand-accent)' }}>
                          {formatMoney(prod.price_cents)}
                        </p>
                      </div>

                      {prod.description && (
                        <p className="text-xs opacity-70 leading-relaxed text-center line-clamp-3">
                          {prod.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => openBuyModal(prod)}
                          className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-3 px-4 text-xs font-extrabold shadow-xs"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          {outOfStock ? 'Produto esgotado' : 'Comprar produto'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailsModalProduct(prod)}
                          title="Informações do produto"
                          aria-label="Informações do produto"
                          className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-full border transition hover:opacity-80"
                          style={{
                            borderColor: 'var(--border)',
                            color: 'var(--text)',
                            backgroundColor: 'var(--bg)',
                          }}
                        >
                          <Info className="h-4 w-4" />
                        </button>
                      </div>

                      {isAdmin && (
                        <div className="flex gap-2 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                          <button
                            type="button"
                            onClick={() => startEditProduct(prod)}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-full border bg-white py-2 text-[11px] font-bold"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <Pencil className="h-3 w-3" /> Editar
                          </button>
                          <button
                            type="button"
                            disabled={busyProductId === prod.id}
                            onClick={() => setConfirmDeleteProduct(prod)}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-full border border-rose-200 bg-rose-50 py-2 text-[11px] font-bold text-rose-700"
                          >
                            <Trash2 className="h-3 w-3" /> Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'orders' && (
        <div className="space-y-4">
          {/* 3 KPI Stat Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="rounded-[20px] border py-3.5 px-2 text-center"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
              }}
            >
              <p className="text-[20px] font-extrabold leading-none">{orders.length}</p>
              <p className="mt-1.5 text-[11px] font-medium opacity-60">Pedidos</p>
            </div>
            <div
              className="rounded-[20px] border py-3.5 px-2 text-center"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
              }}
            >
              <p className="text-[20px] font-extrabold leading-none">{paidOrdersCount}</p>
              <p className="mt-1.5 text-[11px] font-medium opacity-60">Pagos</p>
            </div>
            <div
              className="rounded-[20px] border py-3.5 px-2 text-center"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
              }}
            >
              <p className="text-[20px] font-extrabold leading-none">{pendingOrdersCount}</p>
              <p className="mt-1.5 text-[11px] font-medium opacity-60">Pendentes</p>
            </div>
          </div>

          {/* Filtros horizontais */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 justify-start sm:justify-center">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'paid', label: 'Pagos' },
              { id: 'pending', label: 'Pendentes' },
              { id: 'cancelled', label: 'Cancelados' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOrderFilter(tab.id as typeof orderFilter)}
                className="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold border transition"
                style={
                  orderFilter === tab.id
                    ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                    : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div
              className="rounded-[24px] border p-8 text-center"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
              }}
            >
              <p className="text-xs font-bold">Nenhum pedido encontrado.</p>
              <p className="text-[11px] opacity-65 mt-1">
                Os pedidos feitos na loja aparecerão aqui com acompanhamento.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredOrders.map((order) => {
                const statusInfo =
                  order.payment_status === 'paid'
                    ? { label: 'Pago', bg: '#E3F7ED', color: '#166534' }
                    : order.payment_status === 'cancelled'
                      ? { label: 'Cancelado', bg: '#FFE4E6', color: '#BE123C' }
                      : { label: 'Pendente', bg: '#FEF3C7', color: '#92400E' };

                const methodLabel =
                  order.payment_method === 'pix'
                    ? 'Pix'
                    : order.payment_method === 'card'
                      ? 'Cartão'
                      : 'WhatsApp';

                const whatsappMsg = buildProductOrderMessage(order, clinic.name);
                const targetPhone =
                  isStaffOrAdmin && order.client_phone
                    ? normalizeBrWhatsApp(order.client_phone)
                    : clinicDigits;
                const wppHref = targetPhone
                  ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(whatsappMsg)}`
                  : '';

                return (
                  <article
                    key={order.id}
                    className="rounded-[24px] border p-5 space-y-3.5"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
                    }}
                  >
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}
                      >
                        {order.payment_status === 'paid' && <Check className="h-3 w-3 stroke-[2.5]" />}
                        {statusInfo.label}
                      </span>
                      <span
                        className="rounded-full px-3 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                      >
                        {methodLabel}
                      </span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                        {order.delivery_mode === 'pickup' ? 'Retirar no Studio' : 'Entrega'}
                      </span>
                    </div>

                    <div className="text-center">
                      <h3 className="text-[16px] font-extrabold leading-snug">{order.product_name}</h3>
                      {isStaffOrAdmin && (
                        <p className="text-[11px] opacity-65 mt-0.5">
                          Cliente: {order.client_name}
                          {order.client_phone ? ` • ${order.client_phone}` : ''}
                        </p>
                      )}
                    </div>

                    <div
                      className="rounded-[18px] border px-4 py-1 divide-y text-xs"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: 'var(--border)' }}>
                        <span className="opacity-60">Quantidade</span>
                        <span className="font-bold">{order.quantity}x ({formatMoney(order.unit_price_cents)})</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: 'var(--border)' }}>
                        <span className="opacity-60">Total</span>
                        <span className="font-extrabold" style={{ color: 'var(--brand-accent)' }}>
                          {formatMoney(order.total_cents)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: 'var(--border)' }}>
                        <span className="opacity-60">Data</span>
                        <span className="font-bold">
                          {new Date(order.created_at).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </div>

                    {order.notes && (
                      <p className="text-center text-xs opacity-60 italic">“{order.notes}”</p>
                    )}

                    {order.payment_status !== 'cancelled' && (
                      <div className="flex flex-wrap gap-2">
                        {isStaffOrAdmin && order.payment_status === 'pending' && (
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleConfirmOrderPayment(order)}
                            className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 px-4 text-xs font-bold"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirmar pagamento
                          </button>
                        )}

                        {wppHref && (
                          <a
                            href={wppHref}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#25D366] text-white py-2.5 px-4 text-xs font-bold shadow-xs hover:brightness-95"
                          >
                            <WhatsAppSymbolSvg className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        )}

                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => setConfirmCancelOrder(order)}
                          className="inline-flex items-center justify-center gap-1 rounded-full border bg-white py-2.5 px-4 text-xs font-bold"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancelar
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Detalhes do Produto */}
      {detailsModalProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setDetailsModalProduct(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border bg-white overflow-hidden shadow-2xl"
            style={{ borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {detailsModalProduct.photos[0] && (
              <div className="relative h-52 w-full bg-[#1C1814]">
                <img
                  src={detailsModalProduct.photos[0]}
                  alt={detailsModalProduct.name}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setDetailsModalProduct(null)}
                  className="absolute top-3 right-3 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-3 py-1 text-[10.5px] font-bold"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                >
                  {detailsModalProduct.category}
                </span>
                {!detailsModalProduct.photos[0] && (
                  <button
                    type="button"
                    onClick={() => setDetailsModalProduct(null)}
                    className="h-7 w-7 rounded-full border flex items-center justify-center"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div>
                <h3 className="text-lg font-extrabold">{detailsModalProduct.name}</h3>
                <p className="text-xl font-black mt-0.5" style={{ color: 'var(--brand-accent)' }}>
                  {formatMoney(detailsModalProduct.price_cents)}
                </p>
                <p className="text-[11px] opacity-65 mt-1">
                  Estoque: {detailsModalProduct.stock_qty > 0 ? `${detailsModalProduct.stock_qty} unidade(s)` : 'Esgotado'}
                </p>
              </div>

              <p className="text-xs opacity-75 leading-relaxed whitespace-pre-line">
                {detailsModalProduct.description || 'Produto selecionado especialmente pelo Studio.'}
              </p>

              <button
                type="button"
                disabled={detailsModalProduct.stock_qty <= 0}
                onClick={() => openBuyModal(detailsModalProduct)}
                className="brand-btn w-full rounded-full py-3 text-xs font-extrabold"
              >
                {detailsModalProduct.stock_qty <= 0 ? 'Produto esgotado' : 'Comprar produto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Comprar Produto */}
      {buyModalProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-3"
          onClick={() => setBuyModalProduct(null)}
        >
          <form
            onSubmit={handleCreateOrder}
            className="w-full max-w-md rounded-3xl border bg-white p-5 space-y-4 max-h-[90dvh] overflow-y-auto shadow-2xl"
            style={{ borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {buyModalProduct.photos[0] ? (
                  <img
                    src={buyModalProduct.photos[0]}
                    alt={buyModalProduct.name}
                    className="h-12 w-12 rounded-2xl object-cover border shrink-0"
                    style={{ borderColor: 'var(--border)' }}
                  />
                ) : (
                  <div
                    className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                  >
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-55">
                    {buyModalProduct.category}
                  </p>
                  <h3 className="text-sm font-extrabold leading-snug">{buyModalProduct.name}</h3>
                  <p className="text-xs font-black" style={{ color: 'var(--brand-accent)' }}>
                    {formatMoney(buyModalProduct.price_cents)} cada
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBuyModalProduct(null)}
                className="h-8 w-8 rounded-full border flex items-center justify-center shrink-0"
                style={{ borderColor: 'var(--border)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quantidade */}
            <div
              className="flex items-center justify-between rounded-2xl border px-4 py-3"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <div>
                <p className="text-xs font-extrabold">Quantidade</p>
                <p className="text-[10px] opacity-60">Disponível: {buyModalProduct.stock_qty} unid.</p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="h-8 w-8 rounded-full border bg-white flex items-center justify-center"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-black">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, buyModalProduct.stock_qty), q + 1))
                  }
                  className="h-8 w-8 rounded-full border bg-white flex items-center justify-center"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Entrega / Retirada */}
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold">Entrega ou Retirada</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('pickup')}
                  className="rounded-xl border py-2.5 px-3 text-xs font-bold transition"
                  style={
                    deliveryMode === 'pickup'
                      ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                      : { backgroundColor: 'var(--bg)', color: 'var(--text)', borderColor: 'var(--border)' }
                  }
                >
                  Retirar no Studio
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode('delivery')}
                  className="rounded-xl border py-2.5 px-3 text-xs font-bold transition"
                  style={
                    deliveryMode === 'delivery'
                      ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                      : { backgroundColor: 'var(--bg)', color: 'var(--text)', borderColor: 'var(--border)' }
                  }
                >
                  Combinar entrega
                </button>
              </div>
              {deliveryMode === 'pickup' && (
                <a
                  href={clinic.google_maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--brand-accent)' }} />
                    {clinic.address}
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                </a>
              )}
            </div>

            {/* Pagamento somente Cartão ou Pix */}
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold">Pagamento (Pix ou Cartão)</p>
              <AsaasCheckoutBox
                amountCents={buyModalProduct.price_cents * quantity}
                description={`Produto: ${buyModalProduct.name} (${quantity}x)`}
                customer={{
                  name: user.name,
                  email: user.email,
                  phone: buyPhone || user.phone,
                }}
                allowedMethods={['pix', 'card']}
                isDeposit={false}
                clinicName={clinic.name}
                submitLabel="Pagar e confirmar pedido"
                onConfirmed={async (chosen) => {
                  const cleanPhone = (buyPhone || user.phone || '').trim();
                  let activeUser = user;
                  if (!user.phone && cleanPhone) {
                    activeUser = await backend.updateUserProfile(user.id, { phone: cleanPhone });
                    onUserUpdated(activeUser);
                  }
                  const finalMethod = chosen === 'card' ? 'card' : 'pix';
                  const order = await backend.createProductOrder(activeUser, {
                    productId: buyModalProduct.id,
                    quantity,
                    paymentMethod: finalMethod,
                    deliveryMode,
                    notes: buyNotes,
                  });
                  await backend.updateProductOrderStatus(order.id, 'paid', finalMethod);
                  setBuyModalProduct(null);
                  await onRefresh();
                }}
              />
            </div>
          </form>
        </div>
      )}

      {/* Popup Confirme seu pedido pelo WhatsApp */}
      {confirmWhatsappOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setConfirmWhatsappOrder(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 space-y-3.5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-12 w-12 rounded-full bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center">
              <WhatsAppSymbolSvg className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Confirme seu pedido pelo WhatsApp!</h3>
              <p className="text-xs opacity-70 mt-1">
                Envie a mensagem pronta abaixo para o WhatsApp oficial do Studio confirmar o seu pedido.
              </p>
            </div>
            <pre
              className="rounded-2xl border p-3 text-left text-[11px] whitespace-pre-wrap font-sans max-h-44 overflow-y-auto"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              {buildProductOrderMessage(confirmWhatsappOrder, clinic.name)}
            </pre>
            {clinicDigits && (
              <a
                href={`https://wa.me/${clinicDigits}?text=${encodeURIComponent(
                  buildProductOrderMessage(confirmWhatsappOrder, clinic.name)
                )}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setConfirmWhatsappOrder(null)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] text-white py-3 text-xs font-extrabold shadow-sm"
              >
                <WhatsAppSymbolSvg className="h-4 w-4" />
                Abrir WhatsApp e enviar pedido
              </a>
            )}
            <button
              type="button"
              onClick={() => setConfirmWhatsappOrder(null)}
              className="w-full rounded-full border py-2.5 text-xs font-bold"
              style={{ borderColor: 'var(--border)' }}
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Popup Confirmação Exclusão de Produto (Admin) */}
      {confirmDeleteProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteProduct(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-extrabold">Excluir produto?</h3>
              <p className="text-xs opacity-70 mt-1">
                Tem certeza que deseja remover <strong>{confirmDeleteProduct.name}</strong> da loja?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProduct(null)}
                className="flex-1 rounded-full border py-2.5 text-xs font-bold"
                style={{ borderColor: 'var(--border)' }}
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyProductId === confirmDeleteProduct.id}
                onClick={handleConfirmDeleteProduct}
                className="flex-1 rounded-full bg-rose-600 text-white py-2.5 text-xs font-extrabold"
              >
                {busyProductId === confirmDeleteProduct.id ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Confirmação Cancelamento de Pedido */}
      {confirmCancelOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setConfirmCancelOrder(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-extrabold">Confirmar cancelamento?</h3>
              <p className="text-xs opacity-70 mt-1">
                Deseja cancelar o pedido #{confirmCancelOrder.id} ({confirmCancelOrder.product_name})?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancelOrder(null)}
                className="flex-1 rounded-full border py-2.5 text-xs font-bold"
                style={{ borderColor: 'var(--border)' }}
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyOrderId === confirmCancelOrder.id}
                onClick={handleExecuteCancelOrder}
                className="flex-1 rounded-full bg-rose-600 text-white py-2.5 text-xs font-extrabold"
              >
                {busyOrderId === confirmCancelOrder.id ? 'Cancelando...' : 'Sim, cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox de Foto */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Foto do produto"
            className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
