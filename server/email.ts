// Server-side transactional order confirmation email service.
// Supports Resend API (RESEND_API_KEY) or Brevo SMTP API (BREVO_API_KEY) via environment secrets.
// Never exposes API keys to the client and never fakes delivery when unconfigured.

export interface EmailServiceStatus {
  configured: boolean;
  provider: 'resend' | 'brevo' | null;
  fromAddress: string;
}

export interface OrderEmailPayload {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  address: string;
  city: string;
  note: string;
  subtotal: number;
  discount: number;
  couponCode?: string;
  total: number;
  items: Array<{
    productTitle: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  storeName: string;
  storeCity: string;
  storeWhatsappDisplay: string;
  storeWhatsappLink: string;
  createdAt: string;
}

export interface SendOrderEmailResult {
  sent: boolean;
  status: 'sent' | 'not_configured' | 'skipped' | 'failed';
  provider: 'resend' | 'brevo' | null;
  error?: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPkrEmail(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-PK')}`;
}

export function getEmailServiceStatus(): EmailServiceStatus {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const fromAddress = process.env.EMAIL_FROM?.trim() || 'Tafnoor Corner <onboarding@resend.dev>';

  if (resendKey) {
    return { configured: true, provider: 'resend', fromAddress };
  }
  if (brevoKey) {
    return { configured: true, provider: 'brevo', fromAddress };
  }
  return { configured: false, provider: null, fromAddress: '' };
}

function parseFromHeader(raw: string): { name: string; email: string } {
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, '') || 'Tafnoor Corner', email: match[2].trim() };
  }
  return { name: 'Tafnoor Corner', email: raw.trim() };
}

export function buildOrderConfirmationHtml(p: OrderEmailPayload): string {
  const rowsHtml = p.items
    .map(
      (it) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #ece3ea;color:#220620;font-size:14px;">
            ${escapeHtml(it.productTitle)}
            <div style="font-size:12px;color:#6c4f69;margin-top:2px;">Qty: ${it.quantity} &times; ${formatPkrEmail(it.unitPrice)}</div>
          </td>
          <td style="padding:12px 0;border-bottom:1px solid #ece3ea;color:#220620;font-size:14px;font-weight:600;text-align:right;white-space:nowrap;">
            ${formatPkrEmail(it.lineTotal)}
          </td>
        </tr>
      `
    )
    .join('');

  const waUrl = `https://wa.me/${encodeURIComponent(p.storeWhatsappLink)}?text=${encodeURIComponent(
    `Assalam-o-Alaikum ${p.storeName}! My order number is ${p.orderNumber}.`
  )}`;

  const dateStr = new Date(p.createdAt).toLocaleString('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Order Confirmation ${escapeHtml(p.orderNumber)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f1f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#220620;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e7d9e4;">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1e051c 0%,#300b2e 60%,#461243 100%);padding:30px 28px;text-align:center;">
              <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#e7bf71;margin-bottom:8px;">
                ${escapeHtml(p.storeCity)}
              </div>
              <div style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#ffffff;line-height:1.2;">
                ${escapeHtml(p.storeName)}
              </div>
              <div style="margin-top:16px;display:inline-block;padding:7px 16px;border-radius:999px;background-color:rgba(231,191,113,0.16);border:1px solid rgba(231,191,113,0.45);color:#fff6e2;font-size:12px;font-weight:600;">
                Order Placed &middot; ${escapeHtml(p.orderNumber)}
              </div>
            </td>
          </tr>

          <!-- Greeting -->
          <tr>
            <td style="padding:28px 28px 12px;">
              <h1 style="margin:0 0 10px;font-family:Georgia,serif;font-size:22px;color:#220620;">
                Shukriya, ${escapeHtml(p.customerName)}!
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.65;color:#4f314c;">
                Aapka Cash on Delivery order <strong>${escapeHtml(p.orderNumber)}</strong> receive ho chuka hai. Hamari team Gujrat se quality check aur WhatsApp verification ke baad parcel dispatch karegi.
              </p>
              <p style="margin:10px 0 0;font-size:12px;color:#7c5e79;">
                Order date: ${escapeHtml(dateStr)} (PKT)
              </p>
            </td>
          </tr>

          <!-- Order Summary -->
          <tr>
            <td style="padding:12px 28px 8px;">
              <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#9e1255;font-weight:700;margin-bottom:6px;">
                Order Summary
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${rowsHtml}
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;">
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#6c4f69;">Subtotal</td>
                  <td style="padding:4px 0;font-size:13px;color:#220620;text-align:right;">${formatPkrEmail(p.subtotal)}</td>
                </tr>
                ${
                  p.discount > 0
                    ? `<tr>
                        <td style="padding:4px 0;font-size:13px;color:#c2186a;">Discount${p.couponCode ? ` (${escapeHtml(p.couponCode)})` : ''}</td>
                        <td style="padding:4px 0;font-size:13px;color:#c2186a;text-align:right;">-${formatPkrEmail(p.discount)}</td>
                      </tr>`
                    : ''
                }
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#6c4f69;">Delivery</td>
                  <td style="padding:4px 0;font-size:13px;color:#b88628;font-weight:600;text-align:right;">Free Nationwide</td>
                </tr>
                <tr>
                  <td style="padding:12px 0 4px;border-top:2px solid #220620;font-size:16px;font-weight:700;color:#220620;">Total (Cash on Delivery)</td>
                  <td style="padding:12px 0 4px;border-top:2px solid #220620;font-size:16px;font-weight:700;color:#c2186a;text-align:right;">${formatPkrEmail(p.total)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Delivery Address -->
          <tr>
            <td style="padding:16px 28px;">
              <div style="background-color:#faf5f8;border:1px solid #eadde7;border-radius:12px;padding:16px;">
                <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#9e1255;font-weight:700;margin-bottom:6px;">
                  Delivery Details
                </div>
                <div style="font-size:14px;color:#220620;font-weight:600;">${escapeHtml(p.customerName)}</div>
                <div style="font-size:13px;color:#4f314c;margin-top:4px;line-height:1.5;">
                  ${escapeHtml(p.address)}<br />
                  ${escapeHtml(p.city)}, Pakistan<br />
                  Phone: ${escapeHtml(p.phone)}
                </div>
                ${p.note ? `<div style="font-size:12px;color:#6c4f69;margin-top:8px;">Note: ${escapeHtml(p.note)}</div>` : ''}
              </div>
            </td>
          </tr>

          <!-- CTA -->
          <tr>
            <td style="padding:6px 28px 28px;text-align:center;">
              <a href="${waUrl}" style="display:inline-block;padding:13px 26px;border-radius:999px;background-color:#c2186a;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                Confirm on WhatsApp (${escapeHtml(p.storeWhatsappDisplay)})
              </a>
              <p style="margin:16px 0 0;font-size:12px;color:#7c5e79;line-height:1.5;">
                Pay zero advance &mdash; cash is collected only when your parcel reaches your doorstep.<br />
                7-day damage replacement guarantee from ${escapeHtml(p.storeName)}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendViaProvider(
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): Promise<SendOrderEmailResult> {
  const status = getEmailServiceStatus();
  if (!status.configured || !status.provider) {
    return { sent: false, status: 'not_configured', provider: null };
  }

  try {
    if (status.provider === 'resend') {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: status.fromAddress,
          to: [to],
          subject,
          html,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          sent: false,
          status: 'failed',
          provider: 'resend',
          error: text.slice(0, 200) || `HTTP ${res.status}`,
        };
      }
      return { sent: true, status: 'sent', provider: 'resend' };
    }

    // Brevo transactional email API
    const apiKey = process.env.BREVO_API_KEY!.trim();
    const sender = parseFromHeader(status.fromAddress);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        htmlContent: html,
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        sent: false,
        status: 'failed',
        provider: 'brevo',
        error: text.slice(0, 200) || `HTTP ${res.status}`,
      };
    }
    return { sent: true, status: 'sent', provider: 'brevo' };
  } catch (err) {
    return {
      sent: false,
      status: 'failed',
      provider: status.provider,
      error: err instanceof Error ? err.message : 'Email request failed.',
    };
  }
}

export async function sendOrderConfirmationEmails(
  payload: OrderEmailPayload
): Promise<SendOrderEmailResult> {
  const status = getEmailServiceStatus();
  if (!status.configured) {
    return { sent: false, status: 'not_configured', provider: null };
  }

  const trimmedEmail = payload.customerEmail.trim();
  const subject = `Order Confirmed: ${payload.orderNumber} — ${payload.storeName}`;
  const html = buildOrderConfirmationHtml(payload);

  // Send copy to owner notify address asynchronously (non-blocking)
  const ownerNotify = process.env.OWNER_NOTIFY_EMAIL?.trim() || '';
  if (ownerNotify && ownerNotify.includes('@')) {
    void sendViaProvider(
      ownerNotify,
      `New COD Order ${payload.orderNumber} (${formatPkrEmail(payload.total)}) — ${payload.city}`,
      html,
      trimmedEmail || undefined
    ).catch(() => {});
  }

  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    return { sent: false, status: 'skipped', provider: status.provider };
  }

  return sendViaProvider(trimmedEmail, subject, html);
}

export async function sendTestEmail(toEmail: string, storeName: string): Promise<SendOrderEmailResult> {
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #e7d9e4;border-radius:14px;background:#fff;">
    <h2 style="margin:0 0 8px;color:#300b2e;">${escapeHtml(storeName)} — Email Active</h2>
    <p style="margin:0;color:#4f314c;font-size:14px;line-height:1.6;">
      Mubarak ho! Aapka transactional email system live ho chuka hai. Ab jab bhi koi customer checkout par email enter kar ke order place karega, usko khubsoorat confirmation receipt email jayegi.
    </p>
  </div>`;
  return sendViaProvider(toEmail, `Email Test Successful — ${storeName}`, html);
}
