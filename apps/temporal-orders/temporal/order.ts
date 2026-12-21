export interface Order {
  orderId: string;
  userId: string;
  items: { productId: string; quantity: number }[];
  totalAmount: number;
}

export function parseOrder(value: unknown): Omit<Order, "orderId"> | undefined {
  if (!value || typeof value !== "object") return;
  const { userId, items, totalAmount } = value as Partial<Order>;
  if (
    typeof userId !== "string" || !userId.trim() || userId.length > 100 ||
    !Array.isArray(items) || !items.length || items.length > 100 ||
    !items.every(item => typeof item?.productId === "string" &&
      item.productId.trim() && item.productId.length <= 100 &&
      Number.isSafeInteger(item.quantity) && item.quantity > 0) ||
    typeof totalAmount !== "number" || !Number.isFinite(totalAmount) || totalAmount <= 0
  ) return;
  return { userId, items: items.map(({ productId, quantity }) => ({ productId, quantity })), totalAmount };
}
