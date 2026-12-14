import HeaderActions from "@/components/customer/HeaderActions";
import ThemeToggle from "@/components/customer/ThemeToggle";

export default function TopBar({ name }: { name: string }) {
  return (
    <div className="cx-topbar">
  <ThemeToggle />
  <HeaderActions name={name} />
</div>
  );
}