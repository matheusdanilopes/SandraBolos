import { Store } from "lucide-react";

/** Marca o pedido que nasceu da venda de um bolo da vitrine, não de encomenda. */
export function ProntaEntregaBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-teal-100 text-teal-800">
      <Store size={10} strokeWidth={2.5} />
      Pronta entrega
    </span>
  );
}
