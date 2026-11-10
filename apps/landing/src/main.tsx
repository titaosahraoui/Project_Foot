import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/global.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { buildRootCss } from "./lib/cssVars";

// Design tokens become CSS variables before the first paint.
const tokenStyles = document.createElement("style");
tokenStyles.dataset.tokens = "";
tokenStyles.textContent = buildRootCss();
document.head.append(tokenStyles);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
