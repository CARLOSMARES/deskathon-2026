import React from "react";
import { createRoot } from "react-dom/client";
import { getProjectName } from "@deskathon/shared-js";
import App from "./App.jsx";
import "@liqui-design/glass/tokens.css";
import "./style.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App projectName={getProjectName()} />
  </React.StrictMode>,
);
