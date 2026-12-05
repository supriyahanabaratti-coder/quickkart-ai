
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, getGuestUser } from "@/lib/supabase/client";

type CartProduct = {
  product_id: number;
  quantity: number;
  name: string;
  price: number;
  stock_count: number;
};

type OrderResponse = {
  order_id?: number | string;
};

export default function CheckoutPage() {
  const router = useRouter();

  const [items, setItems] = useState<CartProduct[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [message, setMessage] = useState("");

  const total = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const hasStockIssue = items.some(
    (item) => item.quantity > item.stock_count || item.stock_count <= 0
  );

  useEffect(() => {
    async function loadCheckout() {
      try {
        const user = await getGuestUser();

          if (!user) {
             throw new Error("Unable to sign in. Please try again.");
           }

        const { data: cartData, error: cartError } = await supabase
          .from("cart")
          .select("product_id, quantity")
          .eq("user_id", user.id);

        if (cartError) throw cartError;

        if (!cartData || cartData.length === 0) {
          setItems([]);
          return;
        }

        const productIds = cartData.map((item) => item.product_id);

        const { data: products, error: productError } = await supabase
          .from("products")
          .select("id, name, price, stock_count")
          .in("id", productIds);

        if (productError) throw productError;

        const formattedItems: CartProduct[] = cartData.map((cartItem) => {
          const product = products?.find(
            (p) => Number(p.id) === Number(cartItem.product_id)
          );

          return {
            product_id: Number(cartItem.product_id),
            quantity: Number(cartItem.quantity),
            name: product?.name ?? "Unavailable product",
            price: Number(product?.price ?? 0),
            stock_count: Number(product?.stock_count ?? 0),
          };
        });

        setItems(formattedItems);
      } catch (error) {
        console.error("Checkout loading error:", error);
        setMessage("Unable to load your cart. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadCheckout();
  }, []);

  async function placeOrder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!items.length) {
      setMessage("Your cart is empty.");
      return;
    }

    if (!/^[0-9]{10}$/.test(phone)) {
      setMessage("Enter a valid 10-digit phone number.");
      return;
    }

    if (hasStockIssue) {
      setMessage(
        "Some products have insufficient stock. Please return to shopping and update your cart."
      );
      return;
    }

    try {
      setPlacing(true);
      setMessage("");

      await getGuestUser();

      const { data, error } = await supabase.rpc(
        "place_order_with_stock",
        {
          p_customer_name: name.trim(),
          p_phone: phone,
          p_address: address.trim(),
        }
      );

      if (error) throw error;

      const result = data as OrderResponse | null;
      const orderId = result?.order_id;

      if (!orderId) {
        throw new Error(
          "Order was not confirmed. Please check your orders."
        );
      }

      setItems([]);
      setMessage(`Order placed successfully! Order ID: ${orderId}`);
    } catch (error) {
      console.error("Order placement error:", error);

      setMessage(
        error instanceof Error
          ? `Order failed: ${error.message}`
          : "Unable to place your order."
      );
    } finally {
      setPlacing(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8faf7] px-5 py-10 text-gray-800">
      <div className="mx-auto max-w-3xl">

        <button
          onClick={() => router.push("/")}
          className="mb-6 font-semibold text-green-700"
        >
          ← Back to shopping
        </button>

        <h1 className="text-3xl font-black text-green-700">
          QuickKart Checkout 🛒
        </h1>

        <p className="mt-2 text-gray-500">
          Complete your delivery details.
        </p>

        {loading ? (
          <p className="mt-10 text-center">Loading your cart...</p>
        ) : message.startsWith("Order placed successfully") ? (
          <div className="mt-8 rounded-2xl bg-green-50 p-8 text-center">
            <div className="text-5xl">🎉</div>

            <h2 className="mt-4 text-2xl font-bold text-green-700">
              Order Confirmed!
            </h2>

            <p className="mt-3">{message}</p>

            <button
              onClick={() => router.push("/")}
              className="mt-6 rounded-xl bg-green-600 px-6 py-3 font-bold text-white"
            >
              Continue Shopping
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="text-5xl">🛒</p>

            <h2 className="mt-4 text-xl font-bold">
              Your cart is empty
            </h2>

            <button
              onClick={() => router.push("/")}
              className="mt-5 rounded-xl bg-green-600 px-6 py-3 font-bold text-white"
            >
              Shop Now
            </button>

            {message && (
              <p className="mt-4 text-sm text-red-600">{message}</p>
            )}
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">

            <form
              onSubmit={placeOrder}
              className="rounded-2xl bg-white p-6 shadow-sm"
            >
              <h2 className="mb-5 text-xl font-bold">
                Delivery Details
              </h2>

              <label className="mb-2 block text-sm font-semibold">
                Customer Name
              </label>

              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="mb-4 w-full rounded-xl border p-3 outline-none focus:border-green-600"
              />

              <label className="mb-2 block text-sm font-semibold">
                Phone Number
              </label>

              <input
                required
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="10-digit mobile number"
                className="mb-4 w-full rounded-xl border p-3 outline-none focus:border-green-600"
              />

              <label className="mb-2 block text-sm font-semibold">
                Delivery Address
              </label>

              <textarea
                required
                rows={4}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House number, street, city, PIN code"
                className="mb-5 w-full rounded-xl border p-3 outline-none focus:border-green-600"
              />

              {hasStockIssue && (
                <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  Some items in your cart are no longer available in the requested quantity. Please update your cart before ordering.
                </div>
              )}

              <button
                type="submit"
                disabled={placing || items.length === 0 || hasStockIssue}
                className="w-full rounded-xl bg-green-600 py-3 font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {placing ? "Placing Order..." : "Place Order"}
              </button>

              {message && (
                <p className="mt-4 break-words text-sm text-red-600">
                  {message}
                </p>
              )}
            </form>

            <section className="h-fit rounded-2xl bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-xl font-bold">
                Order Summary
              </h2>

              <div className="space-y-4">
                {items.map((item) => {
                  const insufficientStock =
                    item.quantity > item.stock_count ||
                    item.stock_count <= 0;

                  return (
                    <div
                      key={item.product_id}
                      className="flex justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold">{item.name}</p>

                        <p className="text-gray-500">
                          Quantity: {item.quantity}
                        </p>

                        <p
                          className={`mt-1 text-xs ${
                            insufficientStock
                              ? "font-semibold text-red-600"
                              : "text-green-600"
                          }`}
                        >
                          {item.stock_count <= 0
                            ? "Out of stock"
                            : insufficientStock
                            ? `Only ${item.stock_count} available`
                            : `${item.stock_count} available`}
                        </p>
                      </div>

                      <p className="font-bold">
                        ₹{(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="my-5 border-t" />

              <div className="flex justify-between text-lg font-black">
                <span>Total</span>

                <span className="text-green-700">
                  ₹{total.toFixed(2)}
                </span>
              </div>

              <p className="mt-4 text-xs text-gray-400">
                Payment method: Cash on Delivery (demo)
              </p>
            </section>

          </div>
        )}
      </div>
    </main>
  );
}
