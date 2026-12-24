import React from 'react';
import { APP_BRAND } from '../lib/constants';
import { formatDateTime, formatPKR } from '../lib/format';
import { ExportReceiptPayload } from '../lib/invoiceExport';
import { PaperSize, Shop } from '../lib/types';

interface ReceiptPreviewProps {
  shop: Shop;
  payload: ExportReceiptPayload;
  paperSize: PaperSize;
}

export const ReceiptPreview: React.FC<ReceiptPreviewProps> = ({
  shop,
  payload,
  paperSize,
}) => {
  if (paperSize === 'A4') {
    return (
      <div className="receipt-A4 mx-auto w-full max-w-[794px] bg-white text-slate-900 font-sans border-t-[6px] border-teal-700 p-6 sm:p-9 text-xs leading-relaxed">
        {/* Top Shop & Document Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-300 pb-5">
          <div className="flex items-start gap-3.5 min-w-0">
            {shop.logoDataUrl && (
              <img
                src={shop.logoDataUrl}
                alt={shop.shopName}
                className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
              />
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-slate-900 break-words">
                {shop.shopName}
              </h2>
              {shop.address && (
                <p className="mt-0.5 text-[11px] text-slate-600 break-words">{shop.address}</p>
              )}
              <p className="mt-0.5 text-[11px] font-mono text-slate-700">
                Mobile: {shop.mobileNumber}
              </p>
              {shop.ownerName && (
                <p className="text-[11px] text-slate-500">Owner: {shop.ownerName}</p>
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="font-display text-base font-extrabold uppercase tracking-wide text-teal-800">
              {payload.type === 'invoice'
                ? payload.isReprint
                  ? 'Wholesale Invoice (Reprint)'
                  : 'Wholesale Invoice'
                : 'Payment Receipt'}
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {payload.type === 'invoice'
                ? payload.invoice.invoiceNumber
                : payload.payment.receiptNumber}
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              Date:{' '}
              {payload.type === 'invoice'
                ? payload.invoice.invoiceDate
                : payload.payment.paymentDate}
            </div>
            {payload.type === 'invoice' && (
              <div
                className={`mt-1 font-mono text-[11px] font-bold uppercase ${
                  payload.invoice.paymentStatus === 'paid'
                    ? 'text-emerald-700'
                    : payload.invoice.paymentStatus === 'partial'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                Status: {payload.invoice.paymentStatus}
              </div>
            )}
          </div>
        </div>

        {payload.type === 'invoice' ? (
          <>
            {/* Customer Box */}
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Bill To Customer
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {payload.invoice.customerName}
                </div>
                <div className="text-[11px] text-slate-600">
                  {payload.invoice.customerShopName ? `${payload.invoice.customerShopName} · ` : ''}
                  {payload.invoice.customerMobile ? (
                    <span className="font-mono">{payload.invoice.customerMobile}</span>
                  ) : null}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Payment Method
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {payload.invoice.paymentMethod}
                </div>
                <div className="text-[11px] text-slate-500">
                  Items: {payload.items.length}
                </div>
              </div>
            </div>

            {/* Product Table */}
            <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="px-3 py-2.5 w-10">#</th>
                    <th className="px-3 py-2.5">Product Description</th>
                    <th className="px-3 py-2.5 text-right w-28">Unit Price</th>
                    <th className="px-3 py-2.5 text-right w-20">Qty</th>
                    <th className="px-3 py-2.5 text-right w-32">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payload.items.map((item, idx) => (
                    <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 break-words">
                          {item.productName}
                        </div>
                        {item.productCode && (
                          <div className="font-mono text-[10px] text-slate-500">
                            SKU: {item.productCode}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatPKR(item.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatPKR(item.totalPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Notes + Summary */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
              <div className="sm:col-span-6 space-y-3 text-[11px] text-slate-600">
                {payload.invoice.notes && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Invoice Note
                    </div>
                    <p className="mt-0.5 break-words">{payload.invoice.notes}</p>
                  </div>
                )}
                {shop.invoiceFooterNote && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Terms &amp; Thank You
                    </div>
                    <p className="mt-0.5 break-words">{shop.invoiceFooterNote}</p>
                  </div>
                )}
                <div className="pt-2 text-[10px] text-slate-400">
                  Generated: {formatDateTime(payload.invoice.createdAt || new Date())}
                </div>
              </div>

              <div className="sm:col-span-6 rounded-lg border border-slate-200 overflow-hidden tabular-nums text-[11px]">
                <div className="flex justify-between px-4 py-2 border-b border-slate-100">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatPKR(payload.invoice.subtotal)}
                  </span>
                </div>
                {payload.invoice.discountAmount > 0 && (
                  <div className="flex justify-between px-4 py-2 border-b border-slate-100 text-amber-800">
                    <span>
                      Discount
                      {payload.invoice.discountType === 'percentage'
                        ? ` (${payload.invoice.discountValue}%)`
                        : ''}
                    </span>
                    <span className="font-mono font-semibold">
                      -{formatPKR(payload.invoice.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between px-4 py-2 bg-slate-100 border-b border-slate-200 font-semibold">
                  <span>Net Invoice</span>
                  <span className="font-mono">{formatPKR(payload.invoice.netAmount)}</span>
                </div>
                <div className="flex justify-between px-4 py-2 border-b border-slate-100">
                  <span className="text-slate-600">Previous Balance</span>
                  <span className="font-mono font-medium">
                    {formatPKR(payload.invoice.previousBalance)}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-2.5 bg-slate-900 text-white text-xs font-bold">
                  <span>TOTAL PAYABLE</span>
                  <span className="font-mono">{formatPKR(payload.invoice.totalPayable)}</span>
                </div>
                <div className="flex justify-between px-4 py-2 bg-emerald-50 text-emerald-800 font-semibold border-b border-emerald-100">
                  <span>Received ({payload.invoice.paymentMethod})</span>
                  <span className="font-mono">{formatPKR(payload.invoice.paidAmount)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5 font-bold text-xs bg-slate-50">
                  <span className="text-slate-900">Remaining Balance</span>
                  <span
                    className={`font-mono ${
                      payload.invoice.remainingBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatPKR(payload.invoice.remainingBalance)}
                  </span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Customer</span>
                <span className="font-bold text-slate-900">{payload.payment.customerName}</span>
              </div>
              {payload.payment.customerMobile && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Mobile</span>
                  <span className="font-mono">{payload.payment.customerMobile}</span>
                </div>
              )}
              {payload.payment.invoiceNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Against Invoice</span>
                  <span className="font-mono">{payload.payment.invoiceNumber}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Method</span>
                <span className="font-semibold">{payload.payment.paymentMethod}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2.5">
                <span className="text-slate-600">Previous Balance</span>
                <span className="font-mono font-medium">
                  {formatPKR(payload.payment.previousBalance)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-emerald-700">
                <span>Amount Received</span>
                <span className="font-mono">{formatPKR(payload.payment.amount)}</span>
              </div>
              <div className="flex justify-between rounded bg-slate-900 px-3.5 py-2.5 text-white text-sm font-bold">
                <span>Remaining Balance</span>
                <span className="font-mono">{formatPKR(payload.payment.newBalance)}</span>
              </div>
              {payload.payment.note && (
                <div className="pt-2 text-[11px] text-slate-600">Note: {payload.payment.note}</div>
              )}
            </div>
            <div className="mt-4 text-center text-[11px] text-slate-500">
              Thank you for your payment! · {formatDateTime(payload.payment.createdAt || new Date())}
            </div>
          </>
        )}

        {/* MANDATORY IMMUTABLE DEVELOPER FOOTER */}
        <div className="mt-8 border-t-2 border-slate-900 pt-3.5 text-center leading-snug">
          <div className="font-display text-xs font-extrabold tracking-wide text-slate-900">
            {APP_BRAND.DEVELOPER_NAME} · <span className="font-mono">{APP_BRAND.DEVELOPER_CONTACT}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-600">
            {APP_BRAND.DEVELOPER_FOOTER_LINE}
          </div>
        </div>
      </div>
    );
  }

  // 58mm & 80mm THERMAL RECEIPT LAYOUT
  const is58 = paperSize === '58mm';

  return (
    <div
      className={`mx-auto bg-white text-black font-mono ${
        is58
          ? 'receipt-58mm w-[220px] p-2.5 text-[10px] leading-snug'
          : 'receipt-80mm w-[304px] p-3.5 text-[11px] leading-snug'
      }`}
    >
      {/* Shop Header */}
      <div className="text-center border-b border-dashed border-black pb-2">
        {shop.logoDataUrl && (
          <img
            src={shop.logoDataUrl}
            alt={shop.shopName}
            className="mx-auto mb-1.5 h-10 w-auto max-w-[120px] object-contain grayscale"
          />
        )}
        <div className="text-[13px] font-bold tracking-tight uppercase">{shop.shopName}</div>
        {shop.address && <div className="mt-0.5 break-words">{shop.address}</div>}
        <div className="mt-0.5">Mob: {shop.mobileNumber}</div>
        {payload.type === 'invoice' && payload.isReprint && (
          <div className="mt-1 font-bold tracking-wider">*** REPRINT COPY ***</div>
        )}
        {payload.type === 'payment' && (
          <div className="mt-1 font-bold tracking-wider">PAYMENT RECEIPT</div>
        )}
      </div>

      {payload.type === 'invoice' ? (
        <>
          <div className="border-b border-dashed border-black py-2 space-y-0.5">
            <div className="flex justify-between gap-2">
              <span className="font-bold">Inv#:</span>
              <span className="tabular-nums">{payload.invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Date:</span>
              <span className="tabular-nums">{payload.invoice.invoiceDate}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Customer:</span>
              <span className="text-right font-semibold">{payload.invoice.customerName}</span>
            </div>
            {payload.invoice.customerMobile && (
              <div className="flex justify-between gap-2">
                <span>Mobile:</span>
                <span className="tabular-nums">{payload.invoice.customerMobile}</span>
              </div>
            )}
          </div>

          <div className="border-b border-dashed border-black py-2">
            <div className="flex justify-between border-b border-black pb-1 font-bold">
              <span>ITEM</span>
              <span>TOTAL</span>
            </div>
            <div className="mt-1 space-y-1.5">
              {payload.items.map((item) => (
                <div key={item.id}>
                  <div className="font-semibold break-words">{item.productName}</div>
                  <div className="flex justify-between tabular-nums">
                    <span>
                      Rs. {Math.round(item.unitPrice)} × {item.quantity}
                    </span>
                    <span className="font-semibold">
                      Rs. {Math.round(item.totalPrice).toLocaleString('en-PK')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-b border-dashed border-black py-2 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>{formatPKR(payload.invoice.subtotal)}</span>
            </div>
            {payload.invoice.discountAmount > 0 && (
              <div className="flex justify-between">
                <span>
                  Discount
                  {payload.invoice.discountType === 'percentage'
                    ? ` (${payload.invoice.discountValue}%)`
                    : ''}
                  :
                </span>
                <span>-{formatPKR(payload.invoice.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold">
              <span>Net Invoice:</span>
              <span>{formatPKR(payload.invoice.netAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span>Previous Balance:</span>
              <span>{formatPKR(payload.invoice.previousBalance)}</span>
            </div>
            <div className="flex justify-between border-t border-black pt-1 text-[12px] font-bold">
              <span>TOTAL PAYABLE:</span>
              <span>{formatPKR(payload.invoice.totalPayable)}</span>
            </div>
            <div className="flex justify-between">
              <span>Received ({payload.invoice.paymentMethod}):</span>
              <span>{formatPKR(payload.invoice.paidAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-dashed border-black pt-1 font-bold">
              <span>Remaining Balance:</span>
              <span>{formatPKR(payload.invoice.remainingBalance)}</span>
            </div>
          </div>

          {payload.invoice.notes && (
            <div className="pt-1.5 text-[10px] break-words">Note: {payload.invoice.notes}</div>
          )}
          {shop.invoiceFooterNote && (
            <div className="pt-2 text-center text-[10px]">{shop.invoiceFooterNote}</div>
          )}
          <div className="pt-1 text-center text-[9px]">
            {formatDateTime(payload.invoice.createdAt || new Date())}
          </div>
        </>
      ) : (
        <>
          <div className="border-b border-dashed border-black py-2 space-y-0.5">
            <div className="flex justify-between">
              <span className="font-bold">Receipt#:</span>
              <span className="tabular-nums">{payload.payment.receiptNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>Date:</span>
              <span className="tabular-nums">{payload.payment.paymentDate}</span>
            </div>
            <div className="flex justify-between">
              <span>Customer:</span>
              <span className="font-semibold">{payload.payment.customerName}</span>
            </div>
            {payload.payment.customerMobile && (
              <div className="flex justify-between">
                <span>Mobile:</span>
                <span className="tabular-nums">{payload.payment.customerMobile}</span>
              </div>
            )}
            {payload.payment.invoiceNumber && (
              <div className="flex justify-between">
                <span>Against Inv:</span>
                <span className="tabular-nums">{payload.payment.invoiceNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Method:</span>
              <span>{payload.payment.paymentMethod}</span>
            </div>
          </div>

          <div className="border-b border-dashed border-black py-2.5 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Previous Balance:</span>
              <span>{formatPKR(payload.payment.previousBalance)}</span>
            </div>
            <div className="flex justify-between text-[12px] font-bold">
              <span>Amount Received:</span>
              <span>{formatPKR(payload.payment.amount)}</span>
            </div>
            <div className="flex justify-between border-t border-black pt-1 font-bold">
              <span>Remaining Balance:</span>
              <span>{formatPKR(payload.payment.newBalance)}</span>
            </div>
          </div>

          {payload.payment.note && (
            <div className="border-b border-dashed border-black py-1.5 text-[10px]">
              Note: {payload.payment.note}
            </div>
          )}
          <div className="pt-2 text-center text-[10px]">Thank you for your payment!</div>
          <div className="pt-1 text-center text-[9px]">
            {formatDateTime(payload.payment.createdAt || new Date())}
          </div>
        </>
      )}

      {/* MANDATORY IMMUTABLE DEVELOPER FOOTER */}
      <div className="mt-2.5 border-t border-black pt-2 text-center leading-tight">
        <div className="font-bold text-[10px] tracking-wide">{APP_BRAND.DEVELOPER_NAME}</div>
        <div className="font-bold text-[10px] tabular-nums">{APP_BRAND.DEVELOPER_CONTACT}</div>
        <div className="mt-0.5 text-[9px]">{APP_BRAND.DEVELOPER_FOOTER_LINE}</div>
      </div>
    </div>
  );
};
