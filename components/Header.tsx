import { Bell } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useWorkspace } from "../workspace";
export function Header({ openMenu }: { openMenu: () => void }) {
  const { data, search, setSearch } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <header className="app-header sticky top-0 z-20 border-b border-line bg-canvas p-4 flex flex-wrap items-center gap-3">
      <button
        className="btn md:hidden"
        onClick={openMenu}
        id="open-navigation"
        aria-controls="workspace-navigation"
        aria-label="Open navigation"
      >
        ☰
      </button>
      <h1 className="font-semibold flex-1">{data.settings.workspaceName}</h1>
      <label className="w-full sm:w-60 text-sm">
        Search leads and deals
        <input
          aria-label="Search leads and deals"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!["/leads", "/pipeline"].includes(location.pathname))
              navigate("/leads");
          }}
          type="search"
        />
      </label>
      <button
        className="btn"
        onClick={() => {
          setSearch("");
          navigate("/leads?new=1");
        }}
      >
        New lead
      </button>
      <NavLink
        to="/notifications"
        className={({ isActive }) => `btn gap-2 ${isActive ? "" : "btn-quiet"}`}
      >
        <Bell size={17} aria-hidden="true" />
        Activity
      </NavLink>
    </header>
  );
}
