import { Route, Routes } from "react-router";
import { InstallPrompt } from "./components/InstallPrompt.tsx";
import { useStartPage } from "./lib/startPage.ts";
import { useRouteTransition } from "./lib/useRouteTransition.ts";
import { UpdatePrompt } from "./offline/UpdatePrompt.tsx";
import { AccountPage } from "./pages/AccountPage.tsx";
import { BookPage } from "./pages/BookPage.tsx";
import { CookPage } from "./pages/CookPage.tsx";
import { EditRecipePage } from "./pages/EditRecipePage.tsx";
import { FreezerPage } from "./pages/FreezerPage.tsx";
import { HistoryPage } from "./pages/HistoryPage.tsx";
import { InspirationPage } from "./pages/InspirationPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { ManagePage, ManageSectionPage } from "./pages/ManagePage.tsx";
import { MenuPage } from "./pages/MenuPage.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { Overview } from "./pages/Overview.tsx";
import { PlanPage } from "./pages/PlanPage.tsx";
import { RecipeHistoryPage } from "./pages/RecipeHistoryPage.tsx";
import { RecipePage } from "./pages/RecipePage.tsx";
import { ShoppingPage } from "./pages/ShoppingPage.tsx";
import { WelcomePage } from "./pages/WelcomePage.tsx";
import { WhatsNewPage } from "./whatsnew/WhatsNew.tsx";

export function App() {
  useStartPage();
  const location = useRouteTransition();
  return (
    <>
      <UpdatePrompt />
      <InstallPrompt />
      <Routes location={location}>
        <Route path="/" element={<Overview />} />
        <Route path="/recept/:slug" element={<RecipePage />} />
        <Route path="/boek" element={<BookPage />} />
        <Route path="/recept/:slug/koken" element={<CookPage />} />
        <Route path="/nieuw" element={<EditRecipePage />} />
        <Route path="/recept/:slug/bewerken" element={<EditRecipePage />} />
        <Route path="/recept/:slug/geschiedenis" element={<RecipeHistoryPage />} />
        <Route path="/beheer" element={<ManagePage />} />
        <Route path="/beheer/:section" element={<ManageSectionPage />} />
        <Route path="/weekmenu" element={<MenuPage />} />
        <Route path="/weekmenu/plannen" element={<PlanPage />} />
        <Route path="/weekmenu/geschiedenis" element={<HistoryPage />} />
        <Route path="/weekmenu/inspiratie" element={<InspirationPage />} />
        <Route path="/weekmenu/vriezer" element={<FreezerPage />} />
        <Route path="/weekmenu/boodschappen" element={<ShoppingPage />} />
        <Route path="/welkom" element={<WelcomePage />} />
        <Route path="/inloggen" element={<LoginPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/wat-is-er-nieuw" element={<WhatsNewPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
