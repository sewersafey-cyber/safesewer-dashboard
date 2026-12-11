"use client";
import { useState } from "react";
import { useApp } from "./AppContext";

export default function AckButton({ id }: { id: string }) {
  const { api, refresh, toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn small" disabled={busy} onClick={async () => {
      setBusy(true);
      await api.post(`/alerts/${encodeURIComponent(id)}/ack`, { by: "admin-dashboard" });
      toast("Alert acknowledged and logged");
      refresh();
    }}>Acknowledge</button>
  );
}
