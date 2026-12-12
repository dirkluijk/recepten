import { SearchX } from "lucide-react";
import { Link } from "react-router";
import { iconProps } from "../components/icons.ts";
import { EmptyState } from "../components/States.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";

export function NotFound() {
  return (
    <div className="page">
      <TopBar />
      <main>
        <EmptyState
          icon={<SearchX {...iconProps} size={24} />}
          headingLevel={1}
          title="Recept niet gevonden"
          body="Misschien is het verwijderd of klopt de link niet."
          action={
            <Link to="/" className="button">
              Naar alle recepten
            </Link>
          }
        />
      </main>
      <TabBar />
    </div>
  );
}
