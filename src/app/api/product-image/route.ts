
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("Authorization");
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    if (!token) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    // Verify the user's access token
    const authClient = createClient(supabaseUrl, anonKey);
    const { data: { user }, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Invalid session" },
        { status: 401 }
      );
    }

    const { path } = await request.json();

    if (
      typeof path !== "string" ||
      !path.startsWith("products/") ||
      path.includes("..")
    ) {
      return NextResponse.json(
        { error: "Invalid image path" },
        { status: 400 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: product, error: productError } =
      await adminClient
        .from("products")
        .select("id")
        .eq("image_url", path)
        .maybeSingle();

    if (productError || !product) {
      return NextResponse.json(
        { error: "Product image not found" },
        { status: 404 }
      );
    }

    const { data, error } = await adminClient
      .storage
      .from("product-images")
      .createSignedUrl(path, 3600);

    if (error) {
      return NextResponse.json(
        { error: "Could not create image link" },
        { status: 500 }
      );
    }

    return NextResponse.json({ signedUrl: data.signedUrl });
  } catch {
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
