import React from "react";
import ReactDOM from "react-dom/client";
import "@/index.css";
import App from "@/App";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async function unregisterServiceWorkers() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  for (let registration of registrations) {
    registration.unregister();
  }
}

);
unregisterServiceWorkers()}
