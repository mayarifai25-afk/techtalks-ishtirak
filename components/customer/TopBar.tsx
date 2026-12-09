import HeaderActions from "@/components/customer/HeaderActions";

export default function TopBar({ name }: { name: string }) {
  return (
    <div className="cx-topbar">
      <HeaderActions name={name} />
    </div>
  );
}