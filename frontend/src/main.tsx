import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App, { type InitialBlogData } from "./App";
import "./styles.css";

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Root element not found.");
}

if ("serviceWorker" in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) =>
      Promise.all(registrations.map((registration) => registration.unregister())),
    )
    .catch(() => undefined);
}

const initialDataElement = document.getElementById("initial-blog-data");
const initialBlogData = initialDataElement?.textContent
  ? JSON.parse(initialDataElement.textContent) as InitialBlogData
  : undefined;

const app = (
  <React.StrictMode>
    <BrowserRouter>
      <App initialBlogData={initialBlogData} />
    </BrowserRouter>
  </React.StrictMode>
);

if (initialBlogData) {
  ReactDOM.hydrateRoot(rootElement, app);
} else {
  ReactDOM.createRoot(rootElement).render(app);
}
