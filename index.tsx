import "./index.css";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Demo } from "./pages/Demo";
import { SignIn } from "./components/SignIn";
const Join = React.lazy(() => import("./pages/Join"));
const Inquiry = React.lazy(() =>
  import("./pages/Inquiry").then((module) => ({ default: module.Inquiry })),
);
const Booking = React.lazy(() =>
  import("./pages/Inquiry").then((module) => ({ default: module.Booking })),
);

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const path = window.location.pathname.replace(/\/$/, "");
if (path === "/join") document.title = "Join GlassCRM";
if (path === "/login") document.title = "Sign in | GlassCRM";
if (path === "/inquire") document.title = "Send an inquiry | GlassCRM";
if (path === "/book") document.title = "Book an introduction | GlassCRM";
if (path === "/demo") document.title = "Sample workspace | GlassCRM";
const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <React.Suspense
      fallback={
        <p role="status" className="p-8">
          Loading…
        </p>
      }
    >
      {path === "/login" ? (
        <SignIn />
      ) : path === "/join" ? (
        <Join />
      ) : path === "/demo" ? (
        <Demo />
      ) : path === "/inquire" ? (
        <Inquiry />
      ) : path === "/book" ? (
        <Booking />
      ) : (
        <App />
      )}
    </React.Suspense>
  </React.StrictMode>,
);
