/**
 * App bootstrap.
 * - React 19 createRoot entry
 * - Imports global Tailwind styles
 */
import ReactDOM from "react-dom/client";
import App from "./App";
import "./globals.css";
import { migrateLegacyLocalStorage } from "./utils/storageMigration";

migrateLegacyLocalStorage();

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);