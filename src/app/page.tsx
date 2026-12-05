
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { supabase, getGuestUser } from "@/lib/supabase/client";

import {
  ShoppingCart,
  Search,
  MapPin,
  Plus,
  Minus,
  Clock,
  Sparkles,
  User,
  ChevronRight,
} from "lucide-react";

// Product categories
const categories = [
  { name: "Vegetables", emoji: "🥦", color: "bg-green-100" },
  { name: "Fruits", emoji: "🍎", color: "bg-red-100" },
  { name: "Dairy", emoji: "🥛", color: "bg-blue-100" },
  { name: "Snacks", emoji: "🍿", color: "bg-yellow-100" },
  { name: "Beverages", emoji: "🥤", color: "bg-purple-100" },
  { name: "Bakery", emoji: "🍞", color: "bg-orange-100" },
  { name: "Personal Care", emoji: "🧴", color: "bg-pink-100" },
  { name: "Household", emoji: "🧹", color: "bg-teal-100" },
];

type Product = {
  id: number;
  name: string;
  quantity: string;
  price: number;
  oldPrice: number;
  emoji: string;
  color: string;
  tag: string;
  category: string;
  stock_count: number;
  image_url: string | null;
  signedImageUrl?: string | null;
};

export default function Home() {
  const router = useRouter();

  const [cart, setCart] = useState<Record<number, number>>({});
  const [userId, setUserId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartLoading, setCartLoading] = useState(true);
  const [updatingProduct, setUpdatingProduct] = useState<number | null>(null);

  // Fetch products and private product images
  useEffect(() => {
    async function fetchProducts() {
      try {
        setLoading(true);
        setError("");

        // Create guest session before requesting private image links
        const user = await getGuestUser();

        if (!user) {
          throw new Error("Unable to sign in. Please refresh and try again.");
        }

        const { data, error } = await supabase
          .from("products")
          .select("*")
          .order("id", { ascending: true });

        if (error) throw error;

        const formattedProducts: Product[] = (data ?? []).map((item) => ({
          id: Number(item.id),
          name: item.name,
          quantity: item.quantity,
          price: Number(item.price),
          oldPrice: Number(item.old_price ?? 0),
          emoji: item.emoji ?? "🛒",
          color: item.color ?? "bg-gray-50",
          tag: item.tag ?? "Fresh",
          category: item.category,
          stock_count: Math.max(0, Number(item.stock_count ?? 0)),
          image_url: item.image_url ?? null,
          signedImageUrl: null,
        }));

        // Get current user's access token
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;

        // Generate signed URLs for private bucket images
        const productsWithImages = await Promise.all(
          formattedProducts.map(async (product) => {
            if (!product.image_url || !accessToken) {
              return product;
            }

            try {
              const response = await fetch("/api/product-image", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                  path: product.image_url,
                }),
              });

              if (!response.ok) {
                console.error(
                  "Image request failed:",
                  product.name,
                  response.status
                );
                return product;
              }

              const result = await response.json();

              return {
                ...product,
                signedImageUrl: result.signedUrl ?? null,
              };
            } catch (imageError) {
              console.error(
                `Could not load image for ${product.name}:`,
                imageError
              );

              return product;
            }
          })
        );

        setProducts(productsWithImages);
      } catch (err) {
        console.error("Supabase product error:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load products."
        );
      } finally {
        setLoading(false);
      }
    }

    fetchProducts();
  }, []);

  // Get guest user and load saved cart
  useEffect(() => {
    async function loadCart() {
      try {
        setCartLoading(true);

        const user = await getGuestUser();

        if (!user) {
          throw new Error("Unable to sign in. Please try again.");
        }

        setUserId(user.id);

        const { data, error } = await supabase
          .from("cart")
          .select("product_id, quantity")
          .eq("user_id", user.id);

        if (error) throw error;

        const savedCart: Record<number, number> = {};

        (data ?? []).forEach((item) => {
          savedCart[Number(item.product_id)] = Number(item.quantity);
        });

        setCart(savedCart);
      } catch (err) {
        console.error("Cart loading error:", err);
        alert("Unable to load your cart. Please refresh the page.");
      } finally {
        setCartLoading(false);
      }
    }

    loadCart();
  }, []);

  // Search and category filtering
  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      activeCategory === "All" ||
      product.category === activeCategory;

    return matchesSearch && matchesCategory;
  });

  // Cart calculations
  const cartCount = Object.values(cart).reduce(
    (sum, count) => sum + count,
    0
  );

  const total = products.reduce(
    (sum, product) =>
      sum + product.price * (cart[product.id] || 0),
    0
  );

  // Add, update or remove cart items in Supabase
  async function updateCart(id: number, change: number) {
    if (!userId) {
      alert("Please wait. Your cart is loading...");
      return;
    }

    if (updatingProduct !== null) return;

    try {
      setUpdatingProduct(id);

      const { data, error } = await supabase
        .from("cart")
        .select("quantity")
        .eq("user_id", userId)
        .eq("product_id", id)
        .maybeSingle();

      if (error) throw error;

      const currentQuantity = Number(data?.quantity ?? 0);
      const newQuantity = Math.max(0, currentQuantity + change);
      const selectedProduct = products.find((product) => product.id === id);

      if (!selectedProduct) {
        alert("Product details are still loading. Please try again.");
        return;
      }

      if (change > 0 && selectedProduct.stock_count <= 0) {
        alert("Sorry, this product is out of stock.");
        return;
      }

      if (change > 0 && newQuantity > selectedProduct.stock_count) {
        alert(
          `Only ${selectedProduct.stock_count} item(s) are available in stock.`
        );
        return;
      }

      if (newQuantity === 0) {
        const { error: deleteError } = await supabase
          .from("cart")
          .delete()
          .eq("user_id", userId)
          .eq("product_id", id);

        if (deleteError) throw deleteError;
      } else {
        const { error: upsertError } = await supabase
          .from("cart")
          .upsert(
            {
              user_id: userId,
              product_id: id,
              quantity: newQuantity,
            },
            {
              onConflict: "user_id,product_id",
            }
          );

        if (upsertError) throw upsertError;
      }

      setCart((current) => ({
        ...current,
        [id]: newQuantity,
      }));
    } catch (err) {
      console.error("Cart update error:", err);

      alert(
        err instanceof Error
          ? `Cart update failed: ${err.message}`
          : "Unable to update cart. Please try again."
      );
    } finally {
      setUpdatingProduct(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8faf7] text-gray-800">

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">

          <div className="flex items-center gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-600 text-2xl">
              🛒
            </div>

            <div>
              <h1 className="text-2xl font-black tracking-tight text-green-700">
                QuickKart<span className="text-orange-500">.</span>
              </h1>

              <p className="text-[10px] font-semibold tracking-widest text-gray-400">
                GROCERIES IN MINUTES
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <MapPin className="text-green-600" size={20} />

            <div>
              <p className="text-xs text-gray-400">Delivering to</p>
              <p className="text-sm font-bold">Your Location</p>
            </div>
          </div>

          {/* Desktop Search */}
          <div className="hidden flex-1 items-center gap-2 rounded-xl border bg-gray-50 px-4 py-3 md:flex md:max-w-md">
            <Search size={20} className="text-gray-400" />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for groceries..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <button className="hidden items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold md:flex">
              <User size={18} />
              Login
            </button>

            <button
              onClick={() =>
                document
                  .getElementById("cart-summary")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="relative flex items-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-bold text-white hover:bg-green-700"
            >
              <ShoppingCart size={19} />
              <span className="hidden sm:inline">My Cart</span>

              <span className="rounded-full bg-white px-2 py-0.5 text-xs text-green-700">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Search */}
        <div className="px-5 pb-3 md:hidden">
          <div className="flex items-center gap-2 rounded-xl border bg-gray-50 px-4 py-3">
            <Search size={19} className="text-gray-400" />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search groceries..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-7">

        {/* Delivery Message */}
        <div className="mb-6 flex items-center gap-2 text-sm font-medium text-green-700">
          <Clock size={17} />
          Delivery in 10–20 minutes

          <span className="rounded-full bg-green-100 px-2 py-1 text-xs">
            Fast delivery
          </span>
        </div>

        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-green-800 to-green-600 px-7 py-10 text-white md:px-12 md:py-14">
          <div className="relative z-10 max-w-xl">

            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold">
              <Sparkles size={15} />
              FRESHNESS AT YOUR DOORSTEP
            </span>

            <h2 className="mb-4 text-4xl font-black leading-tight md:text-5xl">
              Groceries delivered{" "}
              <span className="text-yellow-300">fast!</span>
            </h2>

            <p className="mb-7 max-w-md text-sm leading-6 text-green-50 md:text-base">
              Fresh fruits, vegetables and everyday essentials.
              Everything you need, just a few clicks away.
            </p>

            <button
              onClick={() =>
                document
                  .getElementById("products")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="rounded-xl bg-yellow-400 px-6 py-3 font-bold text-green-950 transition hover:bg-yellow-300"
            >
              Shop Now <ChevronRight className="ml-1 inline" size={18} />
            </button>
          </div>

          <div className="absolute -right-5 -top-10 text-[180px] opacity-20 md:right-12 md:text-[250px]">
            🥑
          </div>

          <div className="absolute bottom-4 right-12 hidden text-7xl md:block">
            🥕
          </div>
        </section>

        {/* Categories */}
        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-2xl font-extrabold">
              Shop by category
            </h2>

            <button
              onClick={() => setActiveCategory("All")}
              className="text-sm font-semibold text-green-700"
            >
              Explore all →
            </button>
          </div>

          <div className="grid grid-cols-4 gap-3 md:grid-cols-8">
            {categories.map((category) => (
              <button
                key={category.name}
                onClick={() => setActiveCategory(category.name)}
                className={`flex flex-col items-center gap-2 rounded-2xl p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md ${
                  activeCategory === category.name
                    ? "bg-green-50 ring-2 ring-green-500"
                    : "bg-white"
                }`}
              >
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl text-3xl ${category.color}`}
                >
                  {category.emoji}
                </div>

                <span className="text-center text-xs font-semibold">
                  {category.name}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Products */}
        <section id="products" className="mt-12 pb-12">

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold">
                Fresh picks for you
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Handpicked everyday essentials
              </p>
            </div>

            <select
              value={activeCategory}
              onChange={(e) => setActiveCategory(e.target.value)}
              className="rounded-xl border bg-white px-3 py-2 text-sm outline-none"
            >
              <option value="All">All products</option>

              {categories.map((category) => (
                <option key={category.name} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {/* Loading */}
          {loading && (
            <p className="py-8 text-center text-gray-500">
              Loading fresh products...
            </p>
          )}

          {/* Error */}
          {!loading && error && (
            <div className="rounded-xl bg-red-50 p-6 text-center text-red-700">
              <p className="font-bold">
                Unable to load products.
              </p>

              <p className="mt-2 text-sm">{error}</p>

              <p className="mt-2 text-xs">
                Check your Supabase connection and products table.
              </p>

              <button
                onClick={() => window.location.reload()}
                className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white"
              >
                Try Again
              </button>
            </div>
          )}

          {/* Product Grid */}
          {!loading && !error && (
            <>
              {filteredProducts.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">

                  {filteredProducts.map((product) => (
                    <div
                      key={product.id}
                      className="overflow-hidden rounded-2xl border border-gray-100 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                    >
                      <div
                        className={`relative flex h-32 items-center justify-center overflow-hidden rounded-xl text-6xl ${product.color}`}
                      >
                        {product.signedImageUrl ? (
                          <Image
                            src={product.signedImageUrl}
                            alt={product.name}
                            width={300}
                            height={300}
                            unoptimized
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span>{product.emoji}</span>
                        )}

                        <span className="absolute left-2 top-2 rounded-md bg-green-700 px-2 py-1 text-[9px] font-bold text-white">
                          {product.tag}
                        </span>

                        {product.stock_count <= 0 && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-sm font-extrabold text-white">
                            OUT OF STOCK
                          </span>
                        )}
                      </div>

                      <div className="pt-3">
                        <p className="truncate text-sm font-bold">
                          {product.name}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          {product.quantity}
                        </p>

                        <div className="mt-4 flex items-center justify-between gap-1">
                          <div>
                            <p className="font-extrabold">
                              ₹{product.price}
                            </p>

                            {product.oldPrice > 0 && (
                              <p className="text-xs text-gray-400 line-through">
                                ₹{product.oldPrice}
                              </p>
                            )}
                          </div>

                          {product.stock_count <= 0 ? (
                            <span className="rounded-lg bg-red-100 px-2 py-2 text-[10px] font-bold text-red-700">
                              Out of Stock
                            </span>
                          ) : (cart[product.id] || 0) === 0 ? (
                            <button
                              onClick={() => updateCart(product.id, 1)}
                              disabled={cartLoading || updatingProduct !== null}
                              className="rounded-lg border border-green-600 px-3 py-2 text-xs font-bold text-green-700 hover:bg-green-50 disabled:opacity-50"
                            >
                              ADD <Plus className="ml-1 inline" size={12} />
                            </button>
                          ) : (
                            <div className="flex items-center gap-2 rounded-lg bg-green-600 px-2 py-2 text-white">
                              <button
                                onClick={() => updateCart(product.id, -1)}
                                disabled={updatingProduct !== null}
                                aria-label="Remove one item"
                              >
                                <Minus size={13} />
                              </button>

                              <span className="text-xs font-bold">
                                {cart[product.id]}
                              </span>

                              <button
                                onClick={() => updateCart(product.id, 1)}
                                disabled={
                                  updatingProduct !== null ||
                                  (cart[product.id] || 0) >= product.stock_count
                                }
                                aria-label="Add one item"
                              >
                                <Plus size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                </div>
              ) : (
                <p className="rounded-xl bg-white p-8 text-center text-gray-500">
                  No matching products found. Try another search.
                </p>
              )}
            </>
          )}
        </section>

        {/* Cart Summary */}
        <div
          id="cart-summary"
          className="fixed bottom-4 left-4 right-4 z-30 mx-auto flex max-w-xl items-center justify-between rounded-2xl bg-green-700 p-4 text-white shadow-xl"
        >
          <div className="flex items-center gap-3">
            <ShoppingCart size={22} />

            <div>
              <p className="text-sm font-bold">
                {cartCount} items in cart
              </p>

              <p className="text-xs text-green-100">
                {cartLoading ? "Loading your cart..." : "Your grocery basket"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-lg font-extrabold">
                ₹{total.toFixed(2)}
              </p>

              <p className="text-xs text-green-100">
                Subtotal
              </p>
            </div>

            <button
              onClick={() => router.push("/checkout")}
              disabled={cartCount === 0 || cartLoading}
              className="rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-green-950 transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Checkout →
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t bg-white px-5 py-7 text-center text-sm text-gray-500">
        <p className="font-bold text-green-700">
          QuickKart AI 🛒
        </p>

        <p className="mt-1">
          Fresh groceries. Faster delivery. Smarter shopping.
        </p>

        <p className="mt-3 text-xs">
          © 2026 QuickKart AI. Workshop project.
        </p>
      </footer>
    </main>
  );
}
