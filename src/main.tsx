import { createRoot } from "react-dom/client";

import { App } from "./app/App.tsx";
import { createI18n } from "./i18n/index.ts";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("missing root");
}
const instance = await createI18n("pt-PT");
createRoot(root).render(<App instance={instance} ready={false} />);
