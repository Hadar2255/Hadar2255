import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import SummAIMobileApp from "./SummAIMobileApp.jsx";

const rootEl = document.getElementById("root");

function showBootError(message) {
  if (!rootEl) return;
  rootEl.innerHTML = `
    <div dir="rtl" style="padding:1.5rem;font-family:Heebo,sans-serif;color:#0f2042;max-width:24rem;margin:0 auto;text-align:center">
      <h1 style="font-size:1.1rem;margin-bottom:0.75rem">לא ניתן לטעון את SummAI</h1>
      <p style="font-size:0.875rem;color:#64748b;line-height:1.5">${message}</p>
      <p style="font-size:0.8rem;margin-top:1rem;color:#64748b">
        הרץ: <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px">npm run app</code><br/>
        ואז פתח: <a href="http://localhost:5173" style="color:#059669">localhost:5173</a>
      </p>
    </div>`;
}

if (!rootEl) {
  throw new Error("#root לא נמצא");
}

try {
  createRoot(rootEl).render(
    <StrictMode>
      <SummAIMobileApp />
    </StrictMode>
  );
} catch (err) {
  console.error(err);
  showBootError(err?.message || "שגיאת טעינה");
}
