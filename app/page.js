import Link from "next/link";

export default function HomePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background:
          "radial-gradient(circle at 10% 10%, rgba(21, 91, 133, 0.16), transparent 30%), radial-gradient(circle at 100% 20%, rgba(14, 107, 101, 0.14), transparent 34%), #f3f7fb"
      }}
    >
      <section
        style={{
          maxWidth: "680px",
          width: "100%",
          background: "#fff",
          borderRadius: "20px",
          border: "1px solid rgba(21, 63, 91, 0.14)",
          padding: "30px",
          boxShadow: "0 14px 36px rgba(18, 40, 63, 0.10)",
          display: "grid",
          gap: "14px"
        }}
      >
        <h1 style={{ fontFamily: "var(--font-display), serif", color: "#123a59" }}>CM CRM</h1>
        <p style={{ color: "#3e5368", lineHeight: 1.6 }}>
          Shopify-powered CRM for sales reps to manage customer relationships, appointments, and draft order quotes.
        </p>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Link
            href="/staff/crm"
            style={{
              borderRadius: "12px",
              background: "#155b85",
              color: "#fff",
              padding: "11px 16px",
              fontWeight: 600
            }}
          >
            Open Sales CRM
          </Link>
          <Link
            href="/api/shopify/auth"
            style={{
              borderRadius: "12px",
              background: "#0e6b65",
              color: "#fff",
              padding: "11px 16px",
              fontWeight: 600
            }}
          >
            Connect Shopify
          </Link>
        </div>
      </section>
    </main>
  );
}
