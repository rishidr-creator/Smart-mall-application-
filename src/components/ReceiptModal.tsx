import { Download, Printer, X } from 'lucide-react';
import type { OrderRecord, QueueToken } from '../types/mall';
import { AppLogo } from './AppLogo';
import { QrCodeCanvas } from './QrCodeCanvas';

interface ReceiptModalProps {
  receipt: OrderRecord;
  queueToken?: QueueToken | null;
  shoppingDate?: string;
  shoppingTime?: string;
  onClose: () => void;
}

export function ReceiptModal({ receipt, queueToken, shoppingDate, shoppingTime, onClose }: ReceiptModalProps) {
  const dateObj = new Date(receipt.createdAt);
  const displayDate =
    shoppingDate ||
    dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
  const displayTime =
    shoppingTime ||
    dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  function handleDownloadTxt() {
    const lines = [
      'SMART MALL — DIGITAL RECEIPT',
      'Shop Smart. Scan Fast. Skip the Queue.',
      '----------------------------------------',
      `Order ID:      ${receipt.orderId}`,
      `Date & Time:   ${displayDate} at ${displayTime}`,
      `Shopper:       ${receipt.buyerName}`,
      `Trolley:       ${receipt.trolleyId}`,
      `Counter:       ${receipt.counterId}`,
      `Queue Token:   ${receipt.queueToken}`,
      `Payment:       ${receipt.paymentMethod} (${receipt.paymentStatus})`,
      '----------------------------------------',
      ...receipt.items.map(
        (item) => `${item.qty}x ${item.name} ($${item.priceUsd.toFixed(2)}) = $${item.lineTotalUsd.toFixed(2)}`,
      ),
      '----------------------------------------',
      `Subtotal:      $${receipt.subtotalUsd.toFixed(2)}`,
      `Sales Tax:     $${receipt.taxUsd.toFixed(2)}`,
      `Total Paid:    $${receipt.totalUsd.toFixed(2)}`,
      '----------------------------------------',
      'Thank you for shopping at SMART MALL.',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${receipt.orderId}-receipt.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div
        id="printable-receipt"
        className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Navy Header */}
        <div className="bg-navy-900 text-white px-6 py-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AppLogo size="md" />
            <div>
              <p className="text-xs font-medium text-cyan-300">Digital Receipt · {receipt.paymentStatus}</p>
              <h3 className="text-lg font-bold font-mono tracking-tight">{receipt.orderId}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white print:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Assigned Queue Banner */}
          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700">Assigned Billing Lane &amp; Token</p>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-2xl font-bold font-mono text-navy-900">{receipt.queueToken}</span>
                <span className="text-sm font-medium text-slate-700">{receipt.counterId}</span>
              </div>
              {queueToken && (
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  Queue position #{queueToken.position} · Est. wait ~{queueToken.estimatedWaitMinutes} min · Status: {queueToken.status}
                </p>
              )}
            </div>
            <QrCodeCanvas value={`SMARTMALL:RECEIPT:${receipt.orderId}`} size={76} />
          </div>

          {/* Metadata */}
          <div className="grid grid-cols-2 gap-3 text-xs border-b border-slate-200 pb-4">
            <div>
              <span className="text-slate-500">Shopping Date</span>
              <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{displayDate}</p>
            </div>
            <div>
              <span className="text-slate-500">Shopping Time</span>
              <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{displayTime}</p>
            </div>
            <div>
              <span className="text-slate-500">Smart Trolley</span>
              <p className="font-semibold font-mono text-slate-900 mt-0.5">{receipt.trolleyId}</p>
            </div>
            <div>
              <span className="text-slate-500">Payment Method</span>
              <p className="font-semibold text-slate-900 mt-0.5">{receipt.paymentMethod}</p>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
            {receipt.items.map((item) => (
              <div key={item.productId} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.qty} × ${item.priceUsd.toFixed(2)}
                  </p>
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                  ${item.lineTotalUsd.toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="border-t border-slate-200 pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">${receipt.subtotalUsd.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Sales Tax (8.25%)</span>
              <span className="font-mono tabular-nums">${receipt.taxUsd.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-navy-900 pt-1.5 border-t border-slate-100">
              <span>Final Total Paid</span>
              <span className="font-mono tabular-nums">${receipt.totalUsd.toFixed(2)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Save Copy
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-navy-900 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
