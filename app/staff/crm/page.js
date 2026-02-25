"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./page.module.css";

function parseApiError(json, fallback) {
  return json?.error || fallback;
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString();
}

function formatMoney(amount, currency) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "-";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD"
    }).format(numeric);
  } catch {
    return `${numeric.toFixed(2)} ${currency || "USD"}`;
  }
}

export default function StaffCrmPage() {
  const [session, setSession] = useState({ loading: true, authenticated: false, staffId: "" });
  const [loginStaffId, setLoginStaffId] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [results, setResults] = useState({ customers: [], companies: [] });

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerDetailLoading, setCustomerDetailLoading] = useState(false);
  const [customerDetailError, setCustomerDetailError] = useState("");
  const [customerDetail, setCustomerDetail] = useState(null);

  const [noteInput, setNoteInput] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);
  const [noteError, setNoteError] = useState("");

  const [appointmentTitle, setAppointmentTitle] = useState("");
  const [appointmentAt, setAppointmentAt] = useState("");
  const [appointmentDuration, setAppointmentDuration] = useState("30");
  const [appointmentNotes, setAppointmentNotes] = useState("");
  const [appointmentLoading, setAppointmentLoading] = useState(false);
  const [appointmentError, setAppointmentError] = useState("");

  const [quoteItemTitle, setQuoteItemTitle] = useState("");
  const [quoteItemQty, setQuoteItemQty] = useState("1");
  const [quoteItemPrice, setQuoteItemPrice] = useState("0");
  const [quoteNote, setQuoteNote] = useState("");
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const selectedCompanyId = useMemo(() => {
    return customerDetail?.customer?.companies?.[0]?.id || "";
  }, [customerDetail]);

  const loadSession = async () => {
    try {
      const response = await fetch("/api/staff/auth/session");
      const json = await response.json();
      if (!response.ok) {
        setSession({ loading: false, authenticated: false, staffId: "" });
        return;
      }

      setSession({
        loading: false,
        authenticated: Boolean(json.authenticated),
        staffId: String(json.staffId || "")
      });

      if (json.staffId) {
        setLoginStaffId(String(json.staffId));
      }
    } catch {
      setSession({ loading: false, authenticated: false, staffId: "" });
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginLoading(true);
    setLoginError("");

    try {
      const response = await fetch("/api/staff/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: loginStaffId, pin: loginPin })
      });

      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to sign in"));
      }

      setLoginPin("");
      await loadSession();
    } catch (requestError) {
      setLoginError(requestError.message || "Unable to sign in");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/staff/auth/logout", { method: "POST" }).catch(() => {});
    setSession({ loading: false, authenticated: false, staffId: "" });
    setSelectedCustomerId("");
    setCustomerDetail(null);
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const q = String(searchQuery || "").trim();

    if (q.length < 2) {
      setSearchError("Enter at least 2 characters");
      return;
    }

    setSearchLoading(true);
    setSearchError("");

    try {
      const response = await fetch(`/api/crm/search?q=${encodeURIComponent(q)}`);
      const json = await response.json();

      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to search"));
      }

      setResults({
        customers: Array.isArray(json.customers) ? json.customers : [],
        companies: Array.isArray(json.companies) ? json.companies : []
      });
    } catch (requestError) {
      setSearchError(requestError.message || "Unable to search");
    } finally {
      setSearchLoading(false);
    }
  };

  const loadCustomerDetail = async (customerId) => {
    if (!customerId) return;

    setCustomerDetailLoading(true);
    setCustomerDetailError("");
    setCustomerDetail(null);

    try {
      const response = await fetch(`/api/crm/customer/${encodeURIComponent(customerId)}`);
      const json = await response.json();

      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to load customer"));
      }

      setCustomerDetail(json);
    } catch (requestError) {
      setCustomerDetailError(requestError.message || "Unable to load customer");
    } finally {
      setCustomerDetailLoading(false);
    }
  };

  const handleSelectCustomer = async (customerId) => {
    setSelectedCustomerId(customerId);
    await loadCustomerDetail(customerId);
  };

  const handleAddNote = async (event) => {
    event.preventDefault();
    if (!selectedCustomerId) return;

    const note = String(noteInput || "").trim();
    if (!note) {
      setNoteError("Note is required");
      return;
    }

    setNoteLoading(true);
    setNoteError("");

    try {
      const response = await fetch(`/api/crm/customer/${encodeURIComponent(selectedCustomerId)}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note })
      });
      const json = await response.json();

      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to save note"));
      }

      setNoteInput("");
      await loadCustomerDetail(selectedCustomerId);
    } catch (requestError) {
      setNoteError(requestError.message || "Unable to save note");
    } finally {
      setNoteLoading(false);
    }
  };

  const handleAddAppointment = async (event) => {
    event.preventDefault();
    if (!selectedCustomerId) return;

    setAppointmentLoading(true);
    setAppointmentError("");

    try {
      const response = await fetch(
        `/api/crm/customer/${encodeURIComponent(selectedCustomerId)}/appointments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: appointmentTitle,
            appointmentAt,
            durationMinutes: Number(appointmentDuration),
            notes: appointmentNotes
          })
        }
      );
      const json = await response.json();

      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to save appointment"));
      }

      setAppointmentTitle("");
      setAppointmentAt("");
      setAppointmentDuration("30");
      setAppointmentNotes("");
      await loadCustomerDetail(selectedCustomerId);
    } catch (requestError) {
      setAppointmentError(requestError.message || "Unable to save appointment");
    } finally {
      setAppointmentLoading(false);
    }
  };

  const handleCreateQuote = async (event) => {
    event.preventDefault();
    if (!selectedCustomerId) return;

    setQuoteLoading(true);
    setQuoteError("");

    try {
      const response = await fetch(`/api/crm/customer/${encodeURIComponent(selectedCustomerId)}/quotes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompanyId || null,
          note: quoteNote,
          lineItems: [
            {
              title: quoteItemTitle,
              quantity: Number(quoteItemQty),
              unitPrice: Number(quoteItemPrice)
            }
          ]
        })
      });
      const json = await response.json();

      if (!response.ok || !json.ok) {
        throw new Error(parseApiError(json, "Unable to create quote"));
      }

      setQuoteItemTitle("");
      setQuoteItemQty("1");
      setQuoteItemPrice("0");
      setQuoteNote("");
      await loadCustomerDetail(selectedCustomerId);
    } catch (requestError) {
      setQuoteError(requestError.message || "Unable to create quote");
    } finally {
      setQuoteLoading(false);
    }
  };

  if (session.loading) {
    return (
      <main className={styles.page}>
        <section className={styles.shell}>Loading staff session...</section>
      </main>
    );
  }

  if (!session.authenticated) {
    return (
      <main className={styles.page}>
        <section className={styles.shell}>
          <section className={styles.card}>
            <h1>Staff Sign In</h1>
            <p>CRM access for sales reps.</p>

            <form className={styles.form} onSubmit={handleLogin}>
              <label>
                Staff ID
                <input
                  type="text"
                  value={loginStaffId}
                  onChange={(event) => setLoginStaffId(event.target.value)}
                  required
                />
              </label>

              <label>
                PIN
                <input
                  type="password"
                  inputMode="numeric"
                  value={loginPin}
                  onChange={(event) => setLoginPin(event.target.value)}
                  required
                />
              </label>

              <button type="submit" disabled={loginLoading}>
                {loginLoading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            {loginError ? <p className={styles.error}>{loginError}</p> : null}
          </section>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <section className={styles.shell}>
        <header className={styles.header}>
          <div>
            <h1>Sales CRM</h1>
            <p>Find customers, add call notes, book appointments, and issue draft-order quotes.</p>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={handleLogout}>
            Sign Out
          </button>
        </header>

        <section className={styles.card}>
          <h2>Customer Search</h2>
          <form className={styles.formRow} onSubmit={handleSearch}>
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by name, email, phone"
            />
            <button type="submit" disabled={searchLoading}>
              {searchLoading ? "Searching..." : "Search"}
            </button>
          </form>
          {searchError ? <p className={styles.error}>{searchError}</p> : null}

          <div className={styles.resultColumns}>
            <div>
              <h3>Customers</h3>
              <ul className={styles.list}>
                {results.customers.map((customer) => (
                  <li key={customer.id}>
                    <button
                      type="button"
                      className={customer.id === selectedCustomerId ? styles.activeListButton : styles.listButton}
                      onClick={() => handleSelectCustomer(customer.id)}
                    >
                      <strong>{customer.name}</strong>
                      <span>{customer.email || customer.phone || "No email/phone"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Companies</h3>
              <ul className={styles.list}>
                {results.companies.map((company) => (
                  <li key={company.id} className={styles.companyItem}>
                    <strong>{company.name}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <h2>Customer CRM</h2>
          {customerDetailLoading ? <p>Loading customer details...</p> : null}
          {customerDetailError ? <p className={styles.error}>{customerDetailError}</p> : null}

          {customerDetail?.customer ? (
            <>
              <div className={styles.customerMeta}>
                <h3>{customerDetail.customer.name}</h3>
                <p>{customerDetail.customer.email || "No email"}</p>
                <p>{customerDetail.customer.phone || "No phone"}</p>
                <p>
                  Companies: {customerDetail.customer.companies.map((company) => company.name).join(", ") || "None"}
                </p>
              </div>

              <div className={styles.grid}>
                <article className={styles.subCard}>
                  <h4>Add Note</h4>
                  <form onSubmit={handleAddNote} className={styles.formColumn}>
                    <textarea
                      value={noteInput}
                      onChange={(event) => setNoteInput(event.target.value)}
                      placeholder="Call summary, objections, follow-up details..."
                      rows={4}
                    />
                    <button type="submit" disabled={noteLoading}>
                      {noteLoading ? "Saving..." : "Save Note"}
                    </button>
                  </form>
                  {noteError ? <p className={styles.error}>{noteError}</p> : null}
                  <ul className={styles.activityList}>
                    {(customerDetail.crm?.notes || []).map((note) => (
                      <li key={note.id}>
                        <p>{note.note}</p>
                        <span>
                          {formatDate(note.created_at)} by {note.staff_id}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>

                <article className={styles.subCard}>
                  <h4>Schedule Appointment</h4>
                  <form onSubmit={handleAddAppointment} className={styles.formColumn}>
                    <input
                      type="text"
                      placeholder="Appointment title"
                      value={appointmentTitle}
                      onChange={(event) => setAppointmentTitle(event.target.value)}
                      required
                    />
                    <input
                      type="datetime-local"
                      value={appointmentAt}
                      onChange={(event) => setAppointmentAt(event.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="5"
                      max="480"
                      value={appointmentDuration}
                      onChange={(event) => setAppointmentDuration(event.target.value)}
                    />
                    <textarea
                      value={appointmentNotes}
                      onChange={(event) => setAppointmentNotes(event.target.value)}
                      placeholder="Agenda / context"
                      rows={3}
                    />
                    <button type="submit" disabled={appointmentLoading}>
                      {appointmentLoading ? "Saving..." : "Create Appointment"}
                    </button>
                  </form>
                  {appointmentError ? <p className={styles.error}>{appointmentError}</p> : null}
                  <ul className={styles.activityList}>
                    {(customerDetail.crm?.appointments || []).map((appointment) => (
                      <li key={appointment.id}>
                        <p>{appointment.title}</p>
                        <span>
                          {formatDate(appointment.appointment_at)} ({appointment.duration_minutes} min)
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              </div>

              <article className={styles.subCard}>
                <h4>Create Draft Order Quote</h4>
                <form onSubmit={handleCreateQuote} className={styles.quoteForm}>
                  <input
                    type="text"
                    placeholder="Line item title"
                    value={quoteItemTitle}
                    onChange={(event) => setQuoteItemTitle(event.target.value)}
                    required
                  />
                  <input
                    type="number"
                    min="1"
                    value={quoteItemQty}
                    onChange={(event) => setQuoteItemQty(event.target.value)}
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={quoteItemPrice}
                    onChange={(event) => setQuoteItemPrice(event.target.value)}
                    required
                  />
                  <input
                    type="text"
                    placeholder="Optional quote note"
                    value={quoteNote}
                    onChange={(event) => setQuoteNote(event.target.value)}
                  />
                  <button type="submit" disabled={quoteLoading}>
                    {quoteLoading ? "Creating..." : "Create Quote"}
                  </button>
                </form>
                {quoteError ? <p className={styles.error}>{quoteError}</p> : null}

                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Draft Order</th>
                      <th>Amount</th>
                      <th>Lifecycle</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(customerDetail.crm?.quotes || []).map((quote) => (
                      <tr key={quote.id}>
                        <td>
                          {quote.shopify?.invoiceUrl ? (
                            <a href={quote.shopify.invoiceUrl} target="_blank" rel="noreferrer">
                              {quote.shopify?.draftOrderName || quote.draft_order_name || quote.draft_order_id}
                            </a>
                          ) : (
                            quote.shopify?.draftOrderName || quote.draft_order_name || quote.draft_order_id
                          )}
                        </td>
                        <td>{formatMoney(quote.shopify?.totalAmount || quote.total_amount, quote.shopify?.currencyCode || quote.currency_code)}</td>
                        <td>{quote.lifecycleStage || quote.status || "quote"}</td>
                        <td>
                          {quote.shopify?.financialStatus || "-"} / {quote.shopify?.fulfillmentStatus || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            </>
          ) : (
            <p>Select a customer from search results to start CRM activity.</p>
          )}
        </section>
      </section>
    </main>
  );
}
