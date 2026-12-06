export type AsaasBillingType = 'PIX' | 'BOLETO' | 'CREDIT_CARD';

export interface AsaasChargeRequest {
  billingType: AsaasBillingType;
  valueReais: number;
  dueDate?: string;
  description: string;
  externalReference?: string;
  customer: {
    name: string;
    email: string;
    cpfCnpj?: string;
    mobilePhone?: string;
  };
  creditCard?: {
    holderName: string;
    number: string;
    expiryMonth: string;
    expiryYear: string;
    ccv: string;
  };
  creditCardHolderInfo?: {
    name: string;
    email: string;
    cpfCnpj: string;
    postalCode: string;
    addressNumber: string;
    phone: string;
  };
}

export interface AsaasChargeResponse {
  id: string;
  status: string;
  localStatus: 'pending' | 'paid' | 'overdue' | 'cancelled';
  billingType: AsaasBillingType;
  value: number;
  dueDate: string;
  invoiceUrl: string;
  bankSlipUrl: string;
  identificationField: string;
  pixQrCodeBase64: string;
  pixCopyPaste: string;
}

export const asaasService = {
  async createCharge(payload: AsaasChargeRequest): Promise<AsaasChargeResponse> {
    const res = await fetch('/api/asaas/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        billingType: payload.billingType,
        value: payload.valueReais,
        dueDate: payload.dueDate,
        description: payload.description,
        externalReference: payload.externalReference,
        customer: payload.customer,
        creditCard: payload.creditCard,
        creditCardHolderInfo: payload.creditCardHolderInfo,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Falha ao gerar cobrança no Asaas.');
    }
    return data as AsaasChargeResponse;
  },

  async syncChargeStatus(paymentId: string): Promise<{
    id: string;
    status: string;
    localStatus: 'pending' | 'paid' | 'overdue' | 'cancelled';
    paymentDate: string | null;
  }> {
    const res = await fetch(`/api/asaas/payments?id=${encodeURIComponent(paymentId)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Falha ao consultar status no Asaas.');
    }
    return data as {
      id: string;
      status: string;
      localStatus: 'pending' | 'paid' | 'overdue' | 'cancelled';
      paymentDate: string | null;
    };
  },

  async listAllCharges(): Promise<
    Array<{
      asaas_payment_id: string;
      provider_name: string;
      provider_email: string;
      reference_month: string;
      amount_cents: number;
      due_date: string;
      status: 'pending' | 'paid' | 'overdue' | 'cancelled';
      billing_type: AsaasBillingType;
      boleto_url: string;
      digitable_line: string;
      paid_at: string | null;
    }>
  > {
    const res = await fetch('/api/asaas/payments?list=true');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Falha ao sincronizar cobranças.');
    }
    return ((data as { payments?: any[] }).payments || []) as any[];
  },
};
