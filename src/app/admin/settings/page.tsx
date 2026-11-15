import SettingsTab from "@/components/admin/SettingsTab";

export default function AdminSettingsPage() {
  return (
    <div className="w-full pb-12">
      <SettingsTab isAdmin={true} />
    </div>
  );
}
