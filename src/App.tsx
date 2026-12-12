import { Route, Routes } from "react-router";
import { OfflineBanner } from "./offline/OfflineStatus.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { Overview } from "./pages/Overview.tsx";
import { RecipePage } from "./pages/RecipePage.tsx";

export function App() {
  return (
    <>
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/recept/:slug" element={<RecipePage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
