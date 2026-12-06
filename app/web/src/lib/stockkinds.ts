/** Plain names for kinds of stock movement, shown in stock ledgers and serial history. */
export const MOVE_KIND: Record<string, string> = { opening: 'Opening stock', purchase: 'Purchase', sale: 'Sale', challan_out: 'Delivery challan', goods_receipt: 'Goods receipt',
  sales_return: 'Sales return', purchase_return: 'Purchase return', transfer: 'Transfer', adjust: 'Stock count', consume: 'Consumed', produce: 'Produced',
  rejection_in: 'Rejection in', rejection_out: 'Rejection out' };
