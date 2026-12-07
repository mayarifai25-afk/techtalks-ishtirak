import Sidebar from "../components/Sidebar";
import "../components/Sidebar.css";

export default function WorkerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="worker-layout">

      <Sidebar />

      <div className="worker-main">
        {children}
      </div>

    </div>
  );
}