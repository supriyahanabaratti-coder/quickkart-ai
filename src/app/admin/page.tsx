
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { supabase } from "@/lib/supabase/client";
import {
  Package,
  ShoppingBag,
  Clock,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  Pencil,
  X,
  Save,
  ImagePlus,
} from "lucide-react";

type Product = {
  id: number;
  name: string;
  quantity: string;
  price: number;
  old_price: number | null;
  emoji: string;
  color: string;
  tag: string;
  category: string;
  image_url: string | null;
  stock_count: number;
};

type Order = {
  id: number;
  customer_name: string;
  phone: string;
  address: string;
  total_amount: number;
  status: string;
  created_at: string;
};

const emptyProduct = {
  name: "",
  quantity: "",
  price: "",
  old_price: "",
  emoji: "🥦",
  category: "Vegetables",
  stock_count: "10",
};

export default function AdminDashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<number, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const [newProduct, setNewProduct] = useState(emptyProduct);
  const [newImage, setNewImage] = useState<File | null>(null);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState(emptyProduct);
  const [editImage, setEditImage] = useState<File | null>(null);

  const getSignedImageUrl = useCallback(async (path: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;

    if (!token) return null;

    const response = await fetch("/api/product-image", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ path }),
    });

    if (!response.ok) return null;

    const result = await response.json();
    return result.signedUrl || null;
  }, []);

  const loadDashboard = useCallback(async () => {
    const [productResult, orderResult] = await Promise.all([
      supabase.from("products").select("*").order("id", {
        ascending: false,
      }),
      supabase.from("orders").select("*").order("created_at", {
        ascending: false,
      }),
    ]);

    if (productResult.error) {
      setMessage(productResult.error.message);
    } else {
      const productList = (productResult.data || []) as Product[];
      setProducts(productList);

      const urls: Record<number, string> = {};

      await Promise.all(
        productList.map(async (product) => {
          if (product.image_url) {
            const url = await getSignedImageUrl(product.image_url);
            if (url) urls[product.id] = url;
          }
        })
      );

      setImageUrls(urls);
    }

    if (orderResult.error) {
      setMessage(orderResult.error.message);
    } else {
      setOrders(orderResult.data || []);
    }
  }, [getSignedImageUrl]);

  const checkAdmin = useCallback(async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user || data.user.app_metadata?.role !== "admin") {
      router.replace("/admin/login");
      return;
    }

    await loadDashboard();
    setLoading(false);
  }, [router, loadDashboard]);

  useEffect(() => {
    checkAdmin();
  }, [checkAdmin]);

  const uploadProductImage = useCallback(async (productId: number, file: File) => {
    if (!file.type.startsWith("image/")) {
      throw new Error("Please select a valid image file.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Image size must be less than 5 MB.");
    }

    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";

    if (!["jpg", "jpeg", "png", "webp"].includes(extension)) {
      throw new Error("Only JPG, PNG and WEBP images are supported.");
    }

    const filePath = `products/${productId}-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });

    if (uploadError) throw uploadError;

    const { error: updateError } = await supabase
      .from("products")
      .update({ image_url: filePath })
      .eq("id", productId);

    if (updateError) throw updateError;
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();

    const stock = Number(newProduct.stock_count);

    if (!Number.isInteger(stock) || stock < 0) {
      setMessage("Stock must be a whole number of 0 or more.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const { data, error } = await supabase
        .from("products")
        .insert({
          name: newProduct.name,
          quantity: newProduct.quantity,
          price: Number(newProduct.price),
          old_price: newProduct.old_price
            ? Number(newProduct.old_price)
            : null,
          emoji: newProduct.emoji,
          color: "bg-green-100",
          tag: "Fresh",
          category: newProduct.category,
          stock_count: stock,
        })
        .select()
        .single();

      if (error) throw error;

      if (newImage) {
        await uploadProductImage(data.id, newImage);
      }

      setMessage("Product added successfully!");
      setNewProduct(emptyProduct);
      setNewImage(null);

      await loadDashboard();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to add product."
      );
      await loadDashboard();
    } finally {
      setSaving(false);
    }
  }

  function openEdit(product: Product) {
    setEditingProduct(product);

    setEditForm({
      name: product.name,
      quantity: product.quantity,
      price: String(product.price),
      old_price: product.old_price ? String(product.old_price) : "",
      emoji: product.emoji,
      category: product.category,
      stock_count: String(product.stock_count ?? 0),
    });

    setEditImage(null);
    setMessage("");
  }

  async function handleUpdateProduct(e: React.FormEvent) {
    e.preventDefault();

    if (!editingProduct) return;

    const stock = Number(editForm.stock_count);

    if (!Number.isInteger(stock) || stock < 0) {
      setMessage("Stock must be a whole number of 0 or more.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const { error } = await supabase
        .from("products")
        .update({
          name: editForm.name,
          quantity: editForm.quantity,
          price: Number(editForm.price),
          old_price: editForm.old_price
            ? Number(editForm.old_price)
            : null,
          emoji: editForm.emoji,
          category: editForm.category,
          stock_count: stock,
        })
        .eq("id", editingProduct.id);

      if (error) throw error;

      if (editImage) {
        await uploadProductImage(editingProduct.id, editImage);
      }

      setMessage("Product updated successfully!");
      setEditingProduct(null);
      setEditImage(null);

      await loadDashboard();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to update product."
      );
      await loadDashboard();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(id: number) {
    if (!window.confirm("Are you sure you want to delete this product?")) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Product deleted successfully!");
      await loadDashboard();
    }
  }

  async function updateOrderStatus(id: number, status: string) {
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Order status updated!");
      await loadDashboard();
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading admin dashboard...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-wrap justify-between items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-green-700">QuickKart AI</h1>
            <p className="text-gray-500">Admin Dashboard</p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={loadDashboard}
              className="flex items-center gap-2 bg-white border px-4 py-2 rounded-lg"
            >
              <RefreshCw size={17} /> Refresh
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 bg-red-500 text-white px-4 py-2 rounded-lg"
            >
              <LogOut size={17} /> Logout
            </button>
          </div>
        </header>

        {message && (
          <div className="mb-5 rounded-lg bg-blue-100 text-blue-800 p-3">
            {message}
            <button onClick={() => setMessage("")} className="float-right">
              <X size={18} />
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <StatCard title="Total Products" value={products.length} icon={<Package />} />
          <StatCard title="Total Orders" value={orders.length} icon={<ShoppingBag />} />
          <StatCard
            title="Pending Orders"
            value={orders.filter((o) => o.status === "Pending").length}
            icon={<Clock />}
          />
        </section>

        <section className="bg-white rounded-xl shadow-sm p-5 mb-8">
          <h2 className="text-xl font-bold mb-5">Add New Product</h2>

          <form onSubmit={handleAddProduct} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input required placeholder="Product name" value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} className="border rounded-lg p-3" />
            <input required placeholder="Quantity (e.g. 500g)" value={newProduct.quantity} onChange={(e) => setNewProduct({ ...newProduct, quantity: e.target.value })} className="border rounded-lg p-3" />
            <input required type="number" min="0" step="0.01" placeholder="Price" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })} className="border rounded-lg p-3" />
            <input required type="number" min="0" step="1" placeholder="Available stock (e.g. 20)" value={newProduct.stock_count} onChange={(e) => setNewProduct({ ...newProduct, stock_count: e.target.value })} className="border rounded-lg p-3" />
            <input type="number" min="0" step="0.01" placeholder="Old price (optional)" value={newProduct.old_price} onChange={(e) => setNewProduct({ ...newProduct, old_price: e.target.value })} className="border rounded-lg p-3" />
            <input required placeholder="Emoji (e.g. 🍎)" value={newProduct.emoji} onChange={(e) => setNewProduct({ ...newProduct, emoji: e.target.value })} className="border rounded-lg p-3" />

            <select value={newProduct.category} onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })} className="border rounded-lg p-3">
              <option>Vegetables</option>
              <option>Fruits</option>
              <option>Dairy</option>
              <option>Bakery</option>
              <option>Snacks</option>
              <option>Beverages</option>
            </select>

            <div className="md:col-span-3 border-2 border-dashed rounded-lg p-4">
              <label className="flex items-center gap-2 font-medium mb-2">
                <ImagePlus size={20} /> Product Image (optional)
              </label>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setNewImage(e.target.files?.[0] || null)} className="w-full" />
              {newImage && <p className="text-sm text-green-700 mt-2">Selected: {newImage.name}</p>}
              <p className="text-xs text-gray-500 mt-1">JPG, PNG or WEBP · Maximum 5 MB</p>
            </div>

            <button disabled={saving} className="md:col-span-3 bg-green-600 hover:bg-green-700 text-white rounded-lg p-3 font-semibold disabled:opacity-50">
              <Plus className="inline mr-2" size={18} />
              {saving ? "Saving..." : "Add Product"}
            </button>
          </form>
        </section>

        <section className="bg-white rounded-xl shadow-sm p-5 mb-8">
          <h2 className="text-xl font-bold mb-5">Manage Products ({products.length})</h2>
          <div className="space-y-3">
            {products.map((product) => (
              <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 border rounded-lg p-4">
                <div className="flex items-center gap-3">
                  {imageUrls[product.id] ? (
                    <Image src={imageUrls[product.id]} alt={product.name} width={64} height={64} unoptimized className="w-16 h-16 object-cover rounded-lg" />
                  ) : (
                    <span className="text-3xl">{product.emoji}</span>
                  )}

                  <div>
                    <p className="font-semibold">{product.name}</p>
                    <p className="text-sm text-gray-500">{product.quantity} · ₹{product.price} · {product.category}</p>
                    {product.stock_count > 0 ? (
                      <p className="text-sm text-green-700 font-medium mt-1">Stock: {product.stock_count}</p>
                    ) : (
                      <p className="text-sm text-red-600 font-semibold mt-1">Out of Stock</p>
                    )}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button onClick={() => openEdit(product)} className="flex items-center gap-1 bg-blue-100 text-blue-700 px-3 py-2 rounded-lg">
                    <Pencil size={16} /> Edit
                  </button>
                  <button onClick={() => handleDeleteProduct(product.id)} className="flex items-center gap-1 bg-red-100 text-red-700 px-3 py-2 rounded-lg">
                    <Trash2 size={16} /> Delete
                  </button>
                </div>
              </div>
            ))}
            {products.length === 0 && <p className="text-gray-500">No products available.</p>}
          </div>
        </section>

        {editingProduct && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
            <form onSubmit={handleUpdateProduct} className="bg-white rounded-xl p-6 w-full max-w-xl space-y-4 my-8">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold">Edit Product</h2>
                <button type="button" onClick={() => setEditingProduct(null)}><X /></button>
              </div>

              <input required placeholder="Product name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="border rounded-lg p-3 w-full" />
              <input required placeholder="Quantity" value={editForm.quantity} onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })} className="border rounded-lg p-3 w-full" />
              <input required type="number" min="0" step="1" placeholder="Available stock" value={editForm.stock_count} onChange={(e) => setEditForm({ ...editForm, stock_count: e.target.value })} className="border rounded-lg p-3 w-full" />
              <input required type="number" min="0" step="0.01" placeholder="Price" value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} className="border rounded-lg p-3 w-full" />
              <input type="number" min="0" step="0.01" placeholder="Old price" value={editForm.old_price} onChange={(e) => setEditForm({ ...editForm, old_price: e.target.value })} className="border rounded-lg p-3 w-full" />
              <input required placeholder="Emoji" value={editForm.emoji} onChange={(e) => setEditForm({ ...editForm, emoji: e.target.value })} className="border rounded-lg p-3 w-full" />

              <select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} className="border rounded-lg p-3 w-full">
                <option>Vegetables</option>
                <option>Fruits</option>
                <option>Dairy</option>
                <option>Bakery</option>
                <option>Snacks</option>
                <option>Beverages</option>
              </select>

              <div className="border-2 border-dashed rounded-lg p-4">
                <label className="flex items-center gap-2 font-medium mb-2">
                  <ImagePlus size={20} /> Replace Product Image
                </label>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEditImage(e.target.files?.[0] || null)} className="w-full" />
                {editImage && <p className="text-sm text-green-700 mt-2">Selected: {editImage.name}</p>}
                <p className="text-xs text-gray-500 mt-1">Leave empty to keep the existing image.</p>
              </div>

              <div className="flex gap-3">
                <button type="submit" disabled={saving} className="flex-1 bg-green-600 text-white rounded-lg p-3 disabled:opacity-50">
                  <Save className="inline mr-2" size={17} />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button type="button" onClick={() => setEditingProduct(null)} className="flex-1 bg-gray-200 rounded-lg p-3">Cancel</button>
              </div>
            </form>
          </div>
        )}

        <section className="bg-white rounded-xl shadow-sm p-5">
          <h2 className="text-xl font-bold mb-5">Customer Orders ({orders.length})</h2>
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="border rounded-lg p-4">
                <div className="flex flex-wrap justify-between gap-3 mb-3">
                  <div>
                    <p className="font-bold">Order #{order.id}</p>
                    <p className="text-sm text-gray-500">{order.customer_name} · {order.phone}</p>
                    <p className="text-sm text-gray-500">{order.address}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-green-700">₹{Number(order.total_amount).toFixed(2)}</p>
                    <p className="text-xs text-gray-500">{new Date(order.created_at).toLocaleString()}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-medium">Order Status:</span>
                  <select value={order.status} onChange={(e) => updateOrderStatus(order.id, e.target.value)} className="border rounded-lg p-2">
                    <option>Pending</option>
                    <option>Processing</option>
                    <option>Out for Delivery</option>
                    <option>Delivered</option>
                    <option>Cancelled</option>
                  </select>
                </div>
              </div>
            ))}
            {orders.length === 0 && <p className="text-gray-500">No customer orders yet.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm p-5 flex items-center gap-4">
      <div className="bg-green-100 text-green-700 p-3 rounded-lg">{icon}</div>
      <div>
        <p className="text-sm text-gray-500">{title}</p>
        <p className="text-2xl font-bold">{value}</p>
      </div>
    </div>
  );
}
