import { useEffect } from "react";
import { navigate, useRoute } from "./hooks";
import { Settings } from "./screens/Settings";
import { Songs, SongScreen } from "./screens/Songs";
import { Thoughts } from "./screens/Thoughts";
import { ThoughtScreen } from "./screens/ThoughtScreen";
import { Today } from "./screens/Today";

type Tab = "today" | "thoughts" | "songs" | "settings";

export function App() {
  const { path, params } = useRoute();
  const [head, arg] = path;

  // Scroll to the top whenever the screen changes.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [head, arg]);

  let screen: JSX.Element;
  let tab: Tab = "today";
  let showCapture = true;

  switch (head) {
    case "new":
      screen = <ThoughtScreen key={`new-${params.toString()}`} id={null} params={params} />;
      showCapture = false;
      break;
    case "thought":
      screen = <ThoughtScreen key={arg} id={arg} params={params} />;
      tab = "thoughts";
      showCapture = false;
      break;
    case "thoughts":
      screen = <Thoughts params={params} />;
      tab = "thoughts";
      break;
    case "songs":
      screen = <Songs />;
      tab = "songs";
      break;
    case "song":
      screen = <SongScreen key={arg} id={arg} isNew={params.get("new") === "1"} />;
      tab = "songs";
      showCapture = false; // keeps "Send to laptop" clear; capture is a tap away on Today
      break;
    case "settings":
      screen = <Settings />;
      tab = "settings";
      break;
    default:
      screen = <Today />;
      showCapture = false; // Today has its own capture field at the top
  }

  return (
    <>
      {screen}
      {showCapture && (
        <button className="fab" aria-label="Capture a thought" onClick={() => navigate("new")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}
      <TabBar active={tab} />
    </>
  );
}

const TABS: { key: Tab; label: string; icon: JSX.Element }[] = [
  {
    key: "today",
    label: "Today",
    icon: <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />,
  },
  { key: "thoughts", label: "Thoughts", icon: <path d="M4 6h16M4 11h16M4 16h10" /> },
  { key: "songs", label: "Songs", icon: <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" /> },
  {
    key: "settings",
    label: "Settings",
    icon: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />,
  },
];

function TabBar({ active }: { active: Tab }) {
  return (
    <nav className="tab-bar" aria-label="Main">
      {TABS.map((t) => (
        <button
          key={t.key}
          className="tab"
          aria-current={active === t.key ? "page" : undefined}
          onClick={() => navigate(t.key, { replace: true })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {t.icon}
          </svg>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
