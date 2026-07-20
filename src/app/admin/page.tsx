import { AdminImportConsole } from "@/components/admin-import-console";
import { verifyAdmin } from "@/lib/dal";
import { getLatestImportSnapshot } from "@/lib/imdb-import";
import { getProxySettings } from "@/lib/proxy-settings";

export default async function AdminPage() {
  const viewer = await verifyAdmin();
  const [snapshot, proxySettings] = await Promise.all([
    getLatestImportSnapshot(),
    getProxySettings(),
  ]);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <AdminImportConsole
        initialJob={snapshot.job}
        initialLogs={snapshot.logs}
        initialProxySettings={proxySettings}
        username={viewer.username}
      />
    </div>
  );
}
