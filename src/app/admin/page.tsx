import { AdminImportConsole } from "@/components/admin-import-console";
import { verifyAdmin } from "@/lib/dal";
import { getLatestImportSnapshot } from "@/lib/imdb-import";

export default async function AdminPage() {
  const viewer = await verifyAdmin();
  const snapshot = await getLatestImportSnapshot();

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <AdminImportConsole
        initialJob={snapshot.job}
        initialLogs={snapshot.logs}
        username={viewer.username}
      />
    </div>
  );
}
