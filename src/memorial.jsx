import React from "react";
import { createRoot } from "react-dom/client";
import MemorialWall from "./MemorialWall.jsx";
import layout from "./data/memorial_layout.json";
import "./memorial.css";

const root = createRoot(document.getElementById("memorial-root"));

root.render(<MemorialWall layout={layout} />);
