
"use client";

import { useEffect, useState } from "react";
import { supabase, getGuestUser } from "@/lib/supabase/client";
import {
  Package,
  Clock,
  CheckCircle2,
  Truck,
  MapPin,
  ShoppingBag,
  RefreshCw,
} from "lucide-react";

type Order = {
  id: number;
  customer_name: string;
  phone: string;
  address: string;
  total_amount: number;
  status: string;
  created_at: string;
};

type OrderItem = {
  id: number;
  order_id: number;
  product_name: string;
  quantity: number;
  price: number;
};

const stages = [
  {
    name: "Pending",
    description: "Your order has been received.",
    icon: Package,
  },
  {
    name: "Processing",
    description: "Your groceries are being prepared.",
    icon: Clock,
  },
  {
    name: "Out for Delivery",
    description: "Your order is on its way.",
    icon: Truck,
  },
  {
    name: "Delivered",
    description: "Your groceries have arrived!",
    icon: CheckCircle2,
  },
];

function getStageIndex(status: string) {
  const index = stages.findIndex(
    (stage) => stage.name.toLowerCase() === status?.toLowerCase()
  );

  return index >= 0 ? index : 0;
}

function getDeliveryEstimate(status: string) {
  switch (status.toLowerCase()) {
    case "delivered":
      return "Delivered successfully!";
    case "out for delivery":
      return "Arriving in 10–15 minutes";
    case "processing":
      return "Arriving in 25–35 minutes";
    case "cancelled":
      return "Order cancelled";
    default:
      return "Arriving in 35–45 minutes";
  }
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadOrders();
  }, []);

  async function loadOrders() {
    try {
      setLoading(true);
      setError("");

      const user = await getGuestUser();
       if (!user) {
         throw new Error("Unable to sign in. Please try again.");
        }

      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (orderError) throw orderError;

      const loadedOrders = (orderData || []) as Order[];
      setOrders(loadedOrders);

      if (loadedOrders.length > 0) {
        const orderIds = loadedOrders.map((order) => order.id);

        const { data: itemData, error: itemError } = await supabase
          .from("order_items")
          .select("*")
          .in("order_id", orderIds);

        if (itemError) throw itemError;

        setItems((itemData || []) as OrderItem[]);
      } else {
        setItems([]);
      }
    } catch (err) {
      console.error(err);
      setError("Could not load your orders. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-lg font-semibold text-green-700">
          Loading your orders...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-4xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-green-900">
              My Orders
            </h1>
            <p className="text-gray-500 mt-1">
              Track your QuickKart deliveries
            </p>
          </div>

          <button
            onClick={loadOrders}
            className="flex items-center gap-2 rounded-xl bg-green-700 px-4 py-2 text-white font-semibold hover:bg-green-800"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {/* Error */}
        {error && (
          <p className="mb-5 rounded-xl bg-red-100 p-4 text-red-700">
            {error}
          </p>
        )}

        {/* Empty Orders */}
        {orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
            <ShoppingBag
              size={50}
              className="mx-auto text-gray-400 mb-4"
            />

            <h2 className="text-xl font-bold text-gray-800">
              No orders yet
            </h2>

            <p className="text-gray-500 mt-2">
              Your placed orders will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-6">

            {orders.map((order) => {
              const orderItems = items.filter(
                (item) => item.order_id === order.id
              );

              const currentStage = getStageIndex(order.status);

              const cancelled =
                order.status.toLowerCase() === "cancelled";

              return (
                <section
                  key={order.id}
                  className="rounded-2xl bg-white p-6 shadow-sm border border-gray-100"
                >

                  {/* Order Header */}
                  <div className="flex flex-wrap justify-between gap-3 border-b pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">
                        Order #{order.id}
                      </h2>

                      <p className="text-sm text-gray-500 mt-1">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>

                    <span
                      className={`h-fit rounded-full px-4 py-2 text-sm font-bold ${
                        cancelled
                          ? "bg-red-100 text-red-700"
                          : order.status.toLowerCase() === "delivered"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>

                  {/* Estimated Delivery */}
                  {!cancelled && (
                    <div className="my-5 rounded-xl bg-green-50 border border-green-100 p-4">
                      <div className="flex items-center gap-2 text-green-800">
                        <Truck size={22} />
                        <p className="font-semibold">
                          Estimated Delivery
                        </p>
                      </div>

                      <p className="text-2xl font-bold text-green-700 mt-2">
                        {getDeliveryEstimate(order.status)}
                      </p>

                      <p className="text-sm text-green-700 mt-1">
                        Thank you for shopping with QuickKart!
                      </p>
                    </div>
                  )}

                  {/* Delivery Tracking */}
                  <div className="py-5">
                    <h3 className="font-bold text-gray-900 mb-5">
                      Delivery Tracking
                    </h3>

                    {cancelled ? (
                      <p className="rounded-xl bg-red-50 p-4 text-red-700">
                        This order has been cancelled.
                      </p>
                    ) : (
                      <div className="space-y-5">

                        {stages.map((stage, index) => {
                          const Icon = stage.icon;
                          const completed = index <= currentStage;
                          const current = index === currentStage;

                          return (
                            <div
                              key={stage.name}
                              className="flex gap-4"
                            >
                              <div className="flex flex-col items-center">
                                <div
                                  className={`rounded-full p-3 ${
                                    completed
                                      ? "bg-green-100 text-green-700"
                                      : "bg-gray-100 text-gray-400"
                                  }`}
                                >
                                  <Icon size={22} />
                                </div>

                                {index !== stages.length - 1 && (
                                  <div
                                    className={`w-1 h-7 ${
                                      index < currentStage
                                        ? "bg-green-500"
                                        : "bg-gray-200"
                                    }`}
                                  />
                                )}
                              </div>

                              <div className="pt-1">
                                <p
                                  className={`font-bold ${
                                    completed
                                      ? "text-green-800"
                                      : "text-gray-400"
                                  }`}
                                >
                                  {stage.name}

                                  {current && (
                                    <span className="ml-2 text-xs text-green-600">
                                      Current Status
                                    </span>
                                  )}
                                </p>

                                <p className="text-sm text-gray-500">
                                  {stage.description}
                                </p>
                              </div>
                            </div>
                          );
                        })}

                      </div>
                    )}
                  </div>

                  {/* Order Items */}
                  <div className="border-t pt-4 space-y-3">
                    <h3 className="font-bold text-gray-900">
                      Order Items
                    </h3>

                    {orderItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between text-sm text-gray-600"
                      >
                        <span>
                          {item.product_name} × {item.quantity}
                        </span>

                        <span className="font-semibold">
                          ₹
                          {(
                            Number(item.price) * item.quantity
                          ).toFixed(2)}
                        </span>
                      </div>
                    ))}

                    <div className="border-t pt-3 flex justify-between font-bold text-lg">
                      <span>Total Amount</span>

                      <span className="text-green-700">
                        ₹{Number(order.total_amount).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Customer Details */}
                  <div className="mt-5 rounded-xl bg-gray-50 p-4 space-y-2">
                    <p className="flex items-center gap-2 text-sm text-gray-700">
                      <MapPin size={17} />
                      {order.address}
                    </p>

                    <p className="text-sm text-gray-600">
                      Customer: {order.customer_name}
                    </p>

                    <p className="text-sm text-gray-600">
                      Phone: {order.phone}
                    </p>
                  </div>

                </section>
              );
            })}

          </div>
        )}
      </div>
    </main>
  );
}
