import { Link } from "react-router";
import { TopBar } from "../components/TopBar.tsx";

export function NotFound() {
  return (
    <div className="page">
      <TopBar />
      <main className="status">
        <h1>Niet gevonden</h1>
        <p>Dit recept bestaat niet (meer).</p>
        <Link to="/" className="button">
          Naar alle recepten
        </Link>
      </main>
    </div>
  );
}
